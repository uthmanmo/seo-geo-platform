# ADR-016: AI visibility provider layer (OpenAI as the first answer engine)

Status: Proposed (design only). Owner said yes to starting this design on 2026-12-09 09:05 (WhatsApp, relayed by the main agent). Nothing here is built. No code, no migration, no key, no account, no real call.

## Scope and limits set by the owner

- OpenAI is one provider among several. Official API only. Public docs may be read. No ChatGPT website or app, no Codex.
- No account, no API key, no payment, no real API call until the owner supplies a key through a vault link.
- Credit numbers come from `docs/architecture/ai-visibility-credit-config.md` (approved 2026-12-08): manual Check = 3 runs of one prompt on one engine ("mentioned in N of 3"), 10 credits (15 premium class); scheduled tracking run 5 credits (8 premium) per prompt, engine and weekly run; 1 web search per run; Pro 30 prompts and 3 engines, Agency 150 and 5, Basic none.

## What already exists (read from the repo)

- `packages/providers/src/search-data`: `Provider`, `ProviderResult` (with `Provenance` and `Usage`), `ProviderError` codes, `resolve`-style registry with breaker, quota hook (`allow`), usage hook (`recordUsage`), provenance hook, and a binding config schema (caps default to 0, nothing spends unless set). Categories already include `llm` and `answer_engine`.
- `packages/providers/src/sdk-import-rule.ts`: third-party SDKs (including `openai`) may be imported only under `packages/providers/src`.
- DB tables `sv_provider_bindings` (monthly and per-run USD caps), `sv_provider_usage`, `sv_provider_policies`.
- `packages/credits` ledger: `reserve`, `commit`, `release`, `expire`, `refund`, with idempotency keys; ADR-015 defines the reserve/commit/release pattern for runs.
- Addendum `docs/specs/search-visibility-spec-addendum-coverage-providers.md` (ب-2, ب-3) sketches `AnswerEngineProvider` and a `byok_openai` link that needs a client key.

## Decision

### 1. One interface, OpenAI as an implementation

`AnswerEngineProvider` (category `answer_engine`) is the only way product code asks an AI engine anything.

```ts
interface AnswerRequest {
  prompt: string; // the user's tracked prompt, unchanged
  lang: "ar" | "en" | string;
  country?: string; // ISO 3166-1 alpha-2, maps to the engine's approximate-location setting
  samples: number; // 1 for a tracked run, 3 for a manual Check
  maxSearchesPerSample: 1; // product rule, see section 4
}
interface AnswerSample {
  text: string;
  citations: { url: string; title?: string; start?: number; end?: number }[]; // cited in the text
  sources: string[]; // every URL the engine consulted, when the API returns them
  searchCalls: number; // counted from the response, not trusted from the request
  usageTokens: { input: number; output: number };
  model: string; // the model the API reports it used
}
```

Capabilities (internal: used for routing, cost class and provenance records; NOT shown to customers, see section 7): `engine`, `method` (`api_grounded` for a search-enabled model call), `returnsCitations`, `liveSearch`, `premiumClass`.

Mention detection is NOT done by the provider and NOT by an LLM. It is a pure function in `packages/core` over `AnswerSample` (brand names, domains, Arabic normalization already used elsewhere), so it is testable offline and costs nothing.

### 2. OpenAI implementation (design)

- Endpoint: the Responses API with the hosted `web_search` tool (the older `web_search_preview` is legacy and lacks newer controls). Citations come back as `url_citation` annotations (url, title, position). The full list of consulted URLs is available by asking for `web_search_call.action.sources` in `include`. `search_context_size` (low, medium, high) and `user_location` are request options. Source: OpenAI docs, links below.
- No SDK. A small `fetch` client behind the provider, response parsed with zod (`packages/providers` already depends on zod), so there is no new dependency to pin and the SDK import rule stays as is. If the owner later prefers the official SDK, it goes in `packages/providers/src/answer-engine/openai/` only, exact-pinned.
- The model id is configuration, not a constant. OpenAI retires models on a schedule (its web-search guide lists one that shut down on 2026-10-23), so the id lives in the binding config next to `premiumClass`. Which model is premium class is decided from measured cost, as the config doc already says.
- Request defaults: `search_context_size: low`, one prompt per call, no conversation state, `store: false` where the API supports it (UNVERIFIED, check in the contract test), no tools other than `web_search`.
- Errors map to the existing `ProviderError` codes. Add one code, `NOT_CONFIGURED`, for "no key present". Messages stay code plus provider id only: never upstream text, URLs or keys.

### 3. Keys and kill switch

- The key is read only from the server environment (set by deploy from the vault). Never in the DB, logs, error messages, client code, fixtures or screenshots. `pnpm prepush` secret scan stays on.
- `AI_VISIBILITY_LIVE_ENABLED` defaults to `false`, same pattern as `AUDIT_CRAWL_ENABLED`. With it false, or with no key, the OpenAI provider reports `health().ok = false` with `NOT_CONFIGURED` and the registry skips it. The UI shows "not available yet", never a 0.
- BYOK (customer-supplied key, the addendum's `byok_openai`) is a separate later decision. Not designed here.

### 4. The one-search cap

Owner condition: 1 web search per run, because 3 searches turn the Pro and Agency Check into a loss (config doc, margin table, UNVERIFIED). Enforcement in layers:

1. Ask for one search in the request (`search_context_size: low`, an instruction in the system text).
2. Count `web_search_call` items in the response. If `searchCalls > 1`, the sample is still returned, `usage` records the real count, the event is logged as `over_search_cap`, and an alert counter rises. The user is never charged more than the table price.
3. Per-run and monthly USD caps from `sv_provider_bindings` stop spend before a call (`allow` hook). Caps default to 0.
4. I could not confirm a hard request parameter that limits tool calls in the public reference I read. If one exists, use it as layer 1 and keep layers 2 and 3. UNVERIFIED.

### 5. Credits and runs

- A Check or a tracked run reserves its table price first (`ai:<runId>:reserve`), then commits for the samples that completed and releases the rest (`ai:<runId>:commit`, `ai:<runId>:release`), the same idempotent pattern as ADR-015. A failed run releases in full. A refund after commit stays a manual staff action with a written reason.
- Prices (10/15, 5/8) are read from one config table. The table is the only place the numbers live. Enforcement of plan limits (prompts, engines, Basic excluded) happens when the run is created, before any reserve.
- A manual Check = 3 samples of the same prompt on the same engine, issued as separate calls (so one failure does not void the others). The UI shows "mentioned in N of 3" and the count of samples that actually returned.
- A tracked run = 1 sample per prompt per engine per week (assumption from the margin table, owner to confirm, see open questions). Weekly cadence uses the existing queue (ADR-003).
- Work runs in the worker queue, not in a web request.

### 6. Data model (proposal, no migration in this PR)

Three workspace-scoped tables under the ADR-004 RLS rules: `ai_prompts` (site, text, lang, country, active), `ai_runs` (prompt, engine, kind check or tracked, status, reservation id, started and finished times), `ai_samples` (run, text, citations and sources as JSON, search calls, tokens, model, provenance). Provider usage still goes to `sv_provider_usage` (units, estimated USD). Retention follows ADR-011. Prompts and answers are customer content: they stay inside the workspace and are never used to train or benchmark across workspaces.

### 7. Honesty rules for the UI (later, owner-gated)

- Owner decision 2026-12-09 (Q4): the customer does NOT see an engine label such as "OpenAI API with web search", and does NOT see a note that results may differ from the ChatGPT app. No such text goes into the customer UI. The method, model and provider stay in internal provenance records (`sv_data_provenance`, run records) and in internal docs only.
- Results are samples, not rankings. Never show a mention rate from fewer than 3 samples as a percentage. No invented benchmarks.
- A failed or empty sample shows "no data", not 0 (existing `NO_DATA` rule).

### 8. Privacy and compliance (to review, not claims)

Prompts the user tracks are sent to OpenAI. OpenAI's data-controls page says API data is not used to train its models unless the customer opts in, and that abuse-monitoring logs are kept by default, with Zero Data Retention and Modified Abuse Monitoring available to eligible customers. The privacy page and the DPA list need to name OpenAI as a sub-processor before the first real call. No compliance claim is made here. Owner to decide whether to apply for the retention controls.

### 9. Tests and rollout slices

1. Types, `AnswerEngineProvider`, the config table for prices and caps, and `FakeAnswerEngine` with hand-written fixtures. No network. A test fails if anything under `packages/` makes an HTTP call to an AI host.
2. Pure mention detection in `packages/core`, Arabic and English.
3. OpenAI client behind the provider, tested only against fixtures shaped from the public docs. A contract test file marked skipped until a key exists.
4. Run creation, reserve/commit/release, plan-limit checks, queue job (migration, behind `AI_VISIBILITY_LIVE_ENABLED=false`).
5. UI (owner-gated, screenshots EN and AR).
6. First real call, only after the owner supplies a key through a vault link. Measure real cost, then replace the UNVERIFIED margin table.

## Open questions for the owner

1. Tracked run: one sample per prompt per engine per week. Confirm.
2. Engines at launch for Pro (3) and Agency (5): OpenAI is the first. Which others, and which count as premium class (decided from measured cost, but the list needs a starting point).
3. Apply for OpenAI Zero Data Retention or Modified Abuse Monitoring, or accept the default retention and disclose it?
4. (Answered by the owner on 2026-12-09, see the addendum: no engine label or disclaimer in the customer UI.)

## UNVERIFIED

- Whether the request has a hard cap on search calls. Whether `store: false` is accepted on a web-search call.
- Token counts per run (3,000 in, 800 out are assumptions from the config doc). Margins in the config doc.
- Which model ids will be current when the key arrives.
- Legal fitness of the data flow (sub-processor terms, Saudi PDPL). Not assessed.

## Sources (public docs, read 2026-12-09)

- Web search guide: https://developers.openai.com/api/docs/guides/tools-web-search (Responses API `web_search`, `url_citation` annotations, `sources` via `include`, `search_context_size`, `user_location`, `external_web_access`, `filters`, model retirement table)
- Responses API reference: https://developers.openai.com/api/reference/resources/responses/methods/create
- Pricing: https://developers.openai.com/api/docs/pricing (web search listed at $10.00 per 1k calls plus search content tokens at model rates, for the `web_search` tool with reasoning models)
- Data controls: https://developers.openai.com/api/docs/guides/your-data

## Addendum 2026-12-09: owner answers to the open questions

Owner decisions on the open questions, 2026-12-09 09:34 (WhatsApp, relayed by the main agent):

1. Q1 (decided): a tracked run is one sample per prompt per engine per week.
2. Q2 (proceed): other engines and the meaning of "premium class" are researched in `docs/architecture/ai-engine-comparison-2026-12-09.md` (official APIs, cost per sample, a numeric premium definition, margin check). The owner said to proceed; the premium definition itself is still a proposal until he confirms the numbers.
3. Q3 (decided): Zero Data Retention or Modified Abuse Monitoring is deferred. It is a pre-launch condition that must be settled before the first real customer data goes to any engine, together with the sub-processor list and the privacy page.
4. Q4 (decided): the customer must not see the label "OpenAI API with web search" or any note that results may differ from the ChatGPT app. Section 7 is changed accordingly. Provider, model and method are kept only in internal records and internal docs.

## Addendum 2026-12-09 09:47: premium-class definition decided, slice 1 started

Owner decision (WhatsApp 09:47, relayed by the main agent, answer "موافق"): the premium-engine definition in `docs/architecture/ai-engine-comparison-2026-12-09.md` is approved. By estimated cost per sample (1 search): standard up to $0.020, premium above $0.020 and up to $0.035, above $0.035 not sold at the 10/15 and 5/8 credit prices. This supersedes the "still a proposal" note in the addendum above. Class is re-checked from measured cost after the first real usage.

Slice 1 (types, cost class and credit table, live flag, fake engine, no network) is built in `packages/providers/src/answer-engine/`. Start with cheap (standard class) models only. No key, no call, no account. `AI_VISIBILITY_LIVE_ENABLED` stays false. Any customer UI stays held for the owner.

## Addendum 2026-12-09 11:34: sources shown as links, engine name hidden

Owner decision (WhatsApp 11:34, relayed by the main agent, answer "موافق" to the main agent's proposal): the customer UI shows the sources of an AI answer as clickable links, and does not show the engine name. This keeps the earlier Q4 decision (no engine label, no "may differ from the ChatGPT app" note) and meets the provider's display rule that web results are shown with inline citations as prominent clickable links (see the web search guide in Sources). Provider, model and method stay in internal records only. Any customer UI for this stays held for the owner (screenshots EN and AR, wide and narrow).

## Addendum 2026-12-09 12:10: hybrid metering approved, slice 4

Owner decision (WhatsApp 12:10, relayed by the main agent, "موافق" after the pricing model comparison in `docs/architecture/pricing-model-comparison-2026-12-09.md`): the hybrid model is approved.

- Scheduled AI tracking is a plan quota with no credit debit: Pro 30 prompts on 3 engines, Agency 150 prompts on 5 engines, Basic none. Cadence stays one sample per prompt per engine per week.
- Credits stay for manual checks (10 standard, 15 premium), reports, audits and extra top-ups. Purchased credits are never zeroed; only the unused monthly allowance expires (ADR-005 and the Dec 8 decision are unchanged).
- Top-up price for extra prompts is not decided. It will be set from measured cost after the first real usage.

Slice 4 (quota counters in `ai_tracking_runs`, manual-check credit path, fake engine only, no network, no key, no UI, `AI_VISIBILITY_LIVE_ENABLED` false) is described in `docs/architecture/ai-quota-metering-research-and-design-2026-12-09.md`. Any customer UI or pricing page copy for this stays held for the owner.

## Addendum 2026-12-09 12:26: slice 4 choices approved, profit guard required

Owner decision (WhatsApp 12:26, "موافق"): the three slice-4 choices are approved.

1. A manual check with a partial result is charged in proportion to the samples returned, rounded up (2 of 3 samples at 10 credits is 7). No result is released in full.
2. The quota period is the calendar month of the Monday of the ISO week.
3. There is no daily cap on manual checks. Credits are the only bound. (See the profit guard below: a monthly cap on Agency checks is proposed, not decided.)

The owner also requires that every plan and every action stays profitable. The profit guard (`docs/architecture/profit-guard-2026-12-09.md`) checks margin at the worst-case cost with config inputs and a failing test. The Agency premium check and the Agency plan-level worst case are below the proposed 30% floor and wait for an owner decision.

## Addendum 2026-12-09 12:53: Agency check cap, 400 a month

Owner decision (WhatsApp 12:53, "موافق"): the owner delegated the Agency cap choice, with the aim of guaranteed profit in any case. Chosen: Agency may run at most 400 manual AI checks per calendar month (UTC). The safest of the 400, 500 and 600 options. The 30% margin floor stays.

- The cap lives in `packages/config/ai-quota.defaults.json` (`checks`, override `AI_QUOTA_<PLAN>_CHECKS`, `none` removes it) so it can be raised after real costs are measured. Pro has no cap beyond credits, Basic has no AI checks.
- `AiQuota.checkUsage` counts checks whose reservation is held or committed. A check released in full, or expired, does not count. `runManualCheck` takes an optional `cap` and refuses with `monthly_check_limit` before any credit or engine call.
- Result at worst-case cost (UNVERIFIED inputs): Agency plan worst case 50.3% with standard checks and 41.2% with premium checks (before the cap: 2.0% and a loss). One cell is still under the floor: Agency premium check taken alone, 29.6%. It stays in `acknowledgedBelowMinimum` as owner-pending, because the plan-level worst case is above the floor with the cap.
- The customer message near the limit and the cap on the usage page are UI and stay held for the owner.

## Addendum 2026-12-09 13:10: premium check is 16 credits

Owner decision (WhatsApp 13:10, "موافق"): the premium AI check costs 16 credits instead of 15. Only that number changes. The standard check stays 10, the tracked run prices are unchanged (and scheduled tracking uses no credits under the hybrid model). It lives in one place, `AI_CREDIT_PRICES` in `packages/providers/src/answer-engine/pricing.ts`; the credits page and pricing page copy show it.

Profit guard (UNVERIFIED costs): the Agency premium check alone goes from 29.6% to 34.0%, so it is no longer under the 30% floor and is removed from `acknowledgedBelowMinimum` (the list is empty). Pro premium check 58.5%. Earlier ADR text and research documents that say 15 are the history of the decision, they are not edited.

## Addendum 2026-12-09 15:35: slice 5 backend (inert manual AI check)

Owner "Slice 5 GO" (WhatsApp 15:31, relayed by main): backend only. The UI and its copy stay held for owner approval.

- `runAiCheck` (`apps/web/lib/ai-check-service.ts`) and the server action `runAiCheckAction` (`app/[locale]/(app)/w/[ws]/ai-check/actions.ts`, no page calls it). Order: validate input, owner or admin role, live switch, per-user rate limit, plan, then `runManualCheck` (cap, reserve, run, settle). While `AI_VISIBILITY_LIVE_ENABLED` is not "true" it answers `not_live` before any engine is built, any credit moves or any row is written. The default engine factory throws `NOT_CONFIGURED` (no key plumbing exists), mapped to `not_configured`. Nothing real is ever called.
- Migration 0029 `ai_check_results`: append-only (trigger, also on truncate), RLS select and insert for `app_user`, one row per `(workspace_id, check_id)`. Stores prompt, target, counts, credits charged and source links (at most 20, url and title). No engine or model name. The row is written inside the run, so a failed write releases the reservation and charges nothing.
- A partial result (fewer than 3 samples) is charged in proportion, rounded up, and flagged `partial`. A repeated check id returns the stored row with no second engine call. Refusals: `monthly_check_limit` (used and limit), `not_in_plan` (limit 0), `insufficient_credits`, `engine_failed`, `rate_limited`, `forbidden`, `invalid`.
- `countMentions` and `collectSourceLinks` in `packages/providers/src/answer-engine/mentions.ts`.
- UNVERIFIED: (1) the plan is inferred from this month's monthly grant (no plan column yet); (2) an unknown plan gets no monthly cap, credits are the only bound; (3) the rate limit of 20 per user per hour is a starting value; (4) the live path stays inert until a key arrives through the vault.

## Addendum 2026-12-09 18:50: the plan is stored on the workspace

Owner choice (relayed 18:46): slice C, a stored plan, replacing the plan guess from the monthly grant.

- Migration 0030 adds `workspaces.plan` (`basic`, `pro` or `agency`, check constraint, default `basic`). Every workspace has a plan, so "unknown plan means no cap" can no longer happen. `readUsage` and the AI check read the stored plan; the usage view and the monthly cap use it.
- The default `basic` has no AI checks and no tracking, so a workspace nobody has set yet cannot cost provider money. Existing workspaces are `basic` after the migration until billing (or an operator with the owner role) calls `setWorkspacePlan`, which also writes an `audit_log` row `workspace.plan_changed` with the old and new plan.
- The app role could update or insert any column of `workspaces`, so a member could have upgraded their own plan. Migration 0030 narrows `app_user` to insert `(id, name, slug, created_by, created_at, updated_at)` and update `(name, slug, updated_at)`. A test proves a member cannot set or choose the plan and can still rename.
- `planFromGrant` stays exported (with its tests) but is unused. UNVERIFIED: nothing sets a plan yet (no billing), so every workspace is `basic` and the AI check answers `not_in_plan` until an operator sets one.

## Addendum 2026-12-09 22:05: slice A, safe live wiring (still off)

Owner "نفذ" (relayed 21:58): wire the real engine inside Rasad, behind the same off switch. No key, no real call, `AI_VISIBILITY_LIVE_ENABLED` stays false.

- `createEngineFor` (`apps/web/lib/ai-engine-service.ts`) is now the default engine factory of `runAiCheck`. It builds `OpenAiAnswerEngine` (official API, host from `AI_ENGINE_BASE_URL`, no host in code) wrapped by `GuardedAnswerEngine`. With the flag false, `runAiCheck` still answers `not_live` before any engine is built.
- Guard, checked before every call: kill switch (`AI_ENGINE_KILL_SWITCH=true`), live flag, key, then the hard monthly cap (`AI_ENGINE_MONTHLY_USD_CAP`, no default: empty means no calls). Spent this UTC month plus calls in flight plus this call's estimate must fit, else `BUDGET_EXCEEDED`. An unreadable spend also refuses.
- Per-call cost log: migration 0031 `engine_call_log` (append-only, global, `app_user` can only insert and read the month sum through `engine_spend_this_month()`). It stores counts, tokens, search calls, estimate and measured cost (from `AI_ENGINE_USD_PER_*` rates when set, else null). No prompt, answer, key or host. `compareMeasuredToAssumed` compares measured cost per sample with the profit-guard numbers (null means no data, never 0).
- Transport: `apps/web/lib/fetch-transport.ts`, https only (loopback http only when a test allows it), no redirects, timeout, 2 MB body cap, errors without URL or headers. It is outside `packages/providers/src/answer-engine/` on purpose: the inert-files test there still forbids fetch and process.env.
- The key: the app cannot read the operator vault at run time, so the key is a deploy secret in `AI_ENGINE_API_KEY`, read at each call, never stored or logged. The owner supplies it at flip time through a vault link, and the deploy secret is set from it.
- Operator command `pnpm workspace:set-plan <slug> <plan>` (owner role, writes the `workspace.plan_changed` audit row, never prints the URL).
- UNVERIFIED: the per-sample estimates and rates are owner-supplied config with no default, so every cost number is unverified until measured; the OpenAI request and response shape was written from public docs and never run against the real API; the in-flight counter is per process, so several processes can overshoot the cap by one call each.

## Addendum 2026-12-09 22:25: slice B, part 1 (prompts and the weekly tracking run, backend)

Owner GO for slice B (relayed 22:21). Backend only, fake engines only, flag false. The weekly job (part 2) and the prompts UI (part 3, held for owner approval) are separate PRs.

- Migration 0032: `ai_prompts` (switch off with `active`, never deleted; `app_user` may only insert and update `active`) and `ai_tracking_results` (append-only, one row per workspace, prompt, engine and ISO week, linked to the counted `ai_tracking_runs` row). No answer text is stored: a mentioned flag and source links only. The engine id is internal and never shown.
- `AiTracking` (`packages/credits/src/ai-tracking.ts`): `createPrompt` and `setActive` enforce the plan's active-prompt limit under the workspace lock (Pro 30, Agency 150, Basic refused); `runWeek` takes each active prompt on each injected engine once per week, claims the quota (no credits), asks ONE sample, stores the result, and voids the claim when the engine fails or the store fails, so the slot is free again. A second run in the same week asks nothing again. `history` returns newest week first. Engines are a tiny structural interface, so the package knows no provider.
- UNVERIFIED: which engines a plan runs on (the engine list comes from the job config in part 2); one stored result per slot means a failed week simply has no row (the UI will show "no data", never 0).

## Addendum 2026-12-09 22:35: slice B, part 2 (the weekly tracking job)

- Queue `ai.tracking-weekly` (no retry, 1 hour expiry) and `runTrackingPass`: one pass over the workspaces that have active prompts and are not on basic, each through `AiTracking.runWeek`. A failing workspace is counted and skipped. A stored result is never asked twice, so a rerun in the same week is safe.
- Migration 0033: `ai_tracking_workspaces(limit)`, a job-only definer function that returns workspace ids and the stored plan, plus an owner select policy on `ai_prompts` (forced row security).
- Schedule from config with no default: `AI_TRACKING_CRON` and `AI_TRACKING_LIMIT`, both or none (none means dormant, partial or invalid stops the worker, naming variables only).
- The shipped engine list is empty (`NO_TRACKING_ENGINES`): no real tracking adapter exists and `AI_VISIBILITY_LIVE_ENABLED` is false, so a pass runs nothing and calls nothing. Tests inject fake engines.
- UNVERIFIED / open: which engines each plan runs on, and the real tracking adapter on top of the guarded engine factory (needs the owner's go before any flip). The cron time for the week (a clock number for the owner).
