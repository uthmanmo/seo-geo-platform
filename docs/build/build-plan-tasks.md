# Programming-Ready Backlog — task-by-task build plan
Draft 2026-12-03. Executed **sequentially**, one task per branch/PR, each: plan → approval → tests first → code → CI green → QA rubric ≥ 9/10 (Part 4 §17) → report.

## 0. Gating & numbering (read first)
- `docs/p0-spec.md` §12 is authoritative for P0 task names (15 tasks; T0.7 = Credits ledger). T0.1 and T0.2 are merged.
- **[Update 2026-12-06: ADR-004 and ADR-005 are ACCEPTED (2026-12-03), and T0.3–T0.8 are built. The line below is the original gating, kept for history.]**
- **T0.3–T0.8 (DB schema, RLS, ledger, etc. per p0-spec) are BLOCKED** until Othman approves ADR-004 and ADR-005. This backlog does not start them.
- The tasks below are the **UI/content side** that can proceed now without touching the DB schema: T0.9 (content/catalog — confirm exact name in p0-spec), T0.10 (design system, i18n, RTL), T0.11 (app shell). They are split into sub-tasks `T0.10.1…`. Screens that need backend APIs are built against **mocked API contracts** (MSW or equivalent, TO VERIFY lib) defined below; wiring to real endpoints happens in the backend tasks after approval.
- If p0-spec defines T0.9–T0.11 differently, follow p0-spec and map these sub-tasks to it in your plan.

## Common to every task
Inputs: AGENTS.md, STATE.md, the spec sections named. Outputs: code + tests + docs + STATE.md update + PR. DoD: acceptance tests pass in CI; QA rubric pasted with evidence; security checklist (security-architecture.md §16) pasted; deletions/overwrites listed; TO VERIFY items listed; secret scan run before push.

---

### T-DOCS — Import the documentation set (docs only)
Files: copy the provided Markdown files into `docs/product|design|architecture|security|build/` per build-handbook.md §1 (no edits to ADR-004/005, p0-spec, 00-master).
Acceptance: `ls -R docs` shows files; links in instinct-next-prompt reading order resolve; markdown lint passes (if configured).
Rubric note: dimensions 5–7 N/A.

### T0.10.1 — Design tokens + contrast gate
Spec: Part 1 §3.1, §3.3; Part 2 §9.1, §9.4; Part 4 §15.1–15.2.
Files: `packages/ui/tokens/{color,space,radius,shadow,z,breakpoints,motion}.json`, `packages/ui/tokens/build.ts` (→ `packages/ui/dist-css/tokens.css` generated at build, not committed if under a rebuildable dir), `packages/ui/tokens/index.ts` (typed), `scripts/contrast-check.ts`, `packages/ui/tokens/*.test.ts`.
Acceptance tests:
1. every color token exists for `light` and `dark`;
2. contrast script computes ratios for defined text/background pairs (text on bg/surface-1/surface-2, text-muted on same, brand on surfaces, semantic colors as text) and **fails CI** below WCAG AA thresholds (verify thresholds at w3.org); report lists any failing Part 1 values for Othman (do not silently change brand colors — propose adjusted values);
3. lint rule rejects raw hex / raw z-index in `apps/**` and `packages/ui/components/**`.
Security: N/A beyond deps review.

### T0.10.2 — Typography, fonts, RTL foundation
Spec: Part 1 §3.2, §5. Files: `apps/web/app/fonts/*` (self-hosted subsets; licenses checked — OFL TO VERIFY — license files committed), `packages/ui/styles/base.css` (logical properties, `:root[dir]`), `apps/web/app/[locale]/layout.tsx` (sets `lang`/`dir`).
Acceptance: `/ar` renders `<html lang="ar" dir="rtl">`, `/en` `lang="en" dir="ltr"`; no physical CSS properties (stylelint rule); font files ≤ budget (Part 4 §15.3 target); visual snapshot of type scale AR/EN.

### T0.10.3 — i18n package, catalogs, CI catalog check, pseudo-locales
Spec: Part 3 §14; ADR-D07. Files: `packages/i18n/src/{config,negotiate,format,icu}.ts`, `packages/i18n/messages/{ar,en}/*.json`, `scripts/catalog-check.ts`, pseudo-locales `en-XA`, `ar-XB`.
Acceptance: locale negotiation order user > URL > cookie > Accept-Language (unit table test); ICU plurals render all Arabic categories for 0,1,2,3,11,100 (expected outputs reviewed); catalog-check fails when a key exists in one locale only or placeholders differ; ESLint rule flags literal JSX text; numerals setting switches Latin/Arabic-Indic via `Intl.NumberFormat` `numberingSystem` (`latn`/`arab`).

### T0.10.4 — Arabic normalization utilities (matching only)
Spec: ADR-D14. Files: `packages/i18n/src/arabic/normalize.ts` + tests.
Acceptance: normalizes alef variants (أ إ آ ٱ → ا), ta marbuta/ha (configurable), alef maqsura/ya, removes tatweel and diacritics, Arabic-Indic ↔ Latin digits; idempotent; property-based test (fast-check TO VERIFY) that `normalize(normalize(x)) === normalize(x)`; never used in render paths (lint/test).

### T0.10.5 — Core components batch 1
Spec: Part 1 §8; Part 2 §9.5. Components: Button, IconButton, Input, PasswordInput (+strength meter), Textarea, Checkbox, Radio, Toggle, Select, Combobox, Field (label/hint/error wiring), Alert, Banner, Toast (+region), Dialog, Drawer/Sheet, Tooltip, Popover, Tabs, Stepper, Card, StatCard, ScoreRing, Progress, Badge, Chip, Skeleton, EmptyState, ErrorState, Avatar, Menu, Breadcrumb, Pagination, Table (basic: sortable, sticky header; virtualization later), CodeBlock (copy).
Files: `packages/ui/components/<name>/{<name>.tsx,<name>.test.tsx,<name>.stories.tsx|gallery.tsx,README.md}`.
Acceptance per component: all states rendered in gallery (default/hover/focus/active/disabled/loading/error); keyboard tests (Tab order, Esc closes overlays, arrow keys in menus/tabs, focus trap + return in Dialog); axe zero serious/critical in 4 variants; RTL mirror snapshot; reduced-motion variant; README with do/don't.

### T0.10.6 — Motion system
Spec: Part 1 §4. Files: `packages/ui/motion/{tokens.ts,useReducedMotion.ts,presets.ts}`, RadarSweep component (CSS/Canvas, pauses on `visibilitychange`), ScoreRing count-up, celebration (once-per-milestone guard).
Acceptance: durations/easings from tokens only; `prefers-reduced-motion` → no non-essential motion (test); RadarSweep stops when tab hidden (test with mocked visibility); no layout-thrashing properties animated (lint/code review note).

### T0.11.1 — App frame (TopBar, Sidebar, mobile tabs, layout templates)
Spec: Part 2 §9.2–9.3, §10.0, §10.13. Files: `apps/web/app/[locale]/(app)/layout.tsx`, `packages/ui/patterns/{AppFrame,TopBar,Sidebar,MobileTabBar,PageHeader}.tsx`, `packages/core/flags/flags.ts` (feature flags read API, file-config in P0).
Acceptance: sidebar on right in RTL; collapse persists (localStorage); hidden-by-flag items not rendered and not reachable by URL (404 or flag page); skip link first focusable; landmarks (`header`, `nav`, `main`); mobile tab bar at `< bp.lg`; Lighthouse a11y ≥ target on shell route (target set in plan).

### T0.11.2 — Command palette + keyboard shortcuts cheatsheet
Spec: Part 2 §10.13; Part 4 §16. Files: `packages/ui/patterns/CommandPalette/*`, `apps/web/lib/commands.ts`.
Acceptance: opens with Ctrl/Cmd+K; fuzzy match AR with normalization (T0.10.4) — "اضافه" finds "إضافة موقع"; actions respect permissions; `?` opens shortcut sheet; full keyboard + screen reader (combobox pattern).

### T0.11.3 — System pages + error envelope UI
Spec: Part 2 §10.12; Part 4 §15.7. Files: `apps/web/app/[locale]/not-found.tsx`, `error.tsx`, `/offline`, components `SystemPage`, `ErrorEnvelope` parser in `packages/core/errors`.
Acceptance: each page AR/EN with reference ID copy; 429 page countdown from `Retry-After`; offline detection; no stack traces in production render (test).

### T0.11.4 — Auth & onboarding screens (UI against mocked contracts)
Spec: Part 2 §10.1–10.6; Part 3 §13 copy. Files: `apps/web/app/[locale]/(auth)/{signup,login,login/mfa,verify,verify/[token],forgot,reset/[token],invite/[token]}/page.tsx`, `(app)/onboarding/page.tsx`, `apps/web/mocks/handlers/auth.ts`, `packages/core/contracts/auth.ts` (zod schemas below).
Contract (mock now; real implementation in backend task after approval):
```yaml
POST /api/v1/auth/signup:  req {name: string(1..100), email: email, password: string(12..256)*, acceptTerms: true, locale: ar|en}
                           res 202 {status: "verification_sent"}      # same for existing email
POST /api/v1/auth/login:   req {email, password, returnTo?: string(same-origin)}
                           res 200 {next: "app"|"mfa"|"verify"}  | 401 {error.code: "auth.invalid"} | 423 {error.code:"auth.locked", details.retryAfterSec} | 429
POST /api/v1/auth/verify:  req {token} res 200 {status:"verified"} | 410 {code:"auth.token_expired"} | 409 {code:"auth.already_verified"}
POST /api/v1/auth/verify/resend: res 202 (cooldown → 429 with Retry-After)
POST /api/v1/auth/password/forgot: req {email} res 202
POST /api/v1/auth/password/reset:  req {token, password, revokeOtherSessions: boolean} res 200 | 410
GET  /api/v1/invites/{token}: res 200 {inviterName, workspaceName, role, emailMasked, status: valid|expired|revoked|accepted}
POST /api/v1/invites/{token}/accept|decline: res 200 | 409 {code:"invite.email_mismatch"}
POST /api/v1/workspaces: req {name: string(2..60)*, audience: own|clients, market: ISO3166-1 alpha-2, defaultLocale} res 201 {id, slug}
# * limits TO VERIFY against p0-spec; error envelope per Part 4 §15.7
```
Acceptance: every state in §10.x reachable via mock scenarios (gallery or `?scenario=`); validation messages exactly match catalog; no enumeration in UI copy; autocomplete attributes; Playwright E2E (CI) for happy path + 2 error paths per screen in AR and EN; axe clean.

### T0.11.5 — Today, Sites, Settings, Members, Credits display, Admin jobs (UI against mocks)
Spec: Part 2 §10.7–10.11. Files: `(app)/w/[ws]/{today,sites,settings/[section],credits}/page.tsx`, `(admin)/admin/jobs/page.tsx`, mocks for `GET /me`, `/me/sessions`, `/workspaces/{ws}/members`, `/workspaces/{ws}/sites`, `/workspaces/{ws}/credits/balance|activity` (**shape is a placeholder; final shape follows ADR-005 — do not design ledger semantics**), `/admin/jobs`.
Acceptance: 5 states per screen; role-based hiding (Viewer); archive with Undo; credits UI never computes balances (lint/test: only renders API values); admin route requires staff flag in mock and shows reason field for mutations.

### T0.9 — Content & emails (catalog seed + email templates)
Spec: Part 2 §10 copy tables; Part 3 §13–14. Files: `packages/i18n/messages/{ar,en}/{common,nav,auth,invite,onboarding,today,sites,settings,members,credits,admin,system,errors,a11y,marketing,tools}.json`; `packages/providers/email/templates/{verify,reset,invite,signup-existing,lockout,new-signin,password-changed,email-changed,weekly-digest}.{tsx|mjml}` (engine TO DECIDE: React Email/MJML — TO VERIFY), text versions, `scripts/render-emails.ts` → `./tmp/mail/preview-*.html`.
Acceptance: catalog-check green; emails render AR (`dir=rtl`) and EN; HTML + text parts; no remote images required; links absolute; snapshot tests; preview files generated via FileEmailProvider path; Arabic copy flagged "needs native review" in STATE.md.

### Later (after Othman approves ADR-004/005 and P0 backend tasks): wire UI to real APIs, then P1 backlog
P1 backlog skeleton (detail when P1 starts): T1.1 crawler fetcher + SSRF guard · T1.2 robots/sitemap parser · T1.3 checks engine + issue catalog AR/EN · T1.4 audit jobs + progress · T1.5 audit UI (Part 2 §11.1–11.5) · T1.6 GEO readiness checks + free tool · T1.7 schema builder · T1.8 scheduled audits + diff · T1.9 notifications + PWA · T1.10 help center + methodology pages · T1.11 marketing site launch pages (Part 3 §12) · T1.12 observability (OTel, alerts) · T1.13 billing (payments-architecture.md) if Blueprint schedules it here.

## DB schema drafts (reference only — NOT migrations; apply only inside the p0-spec task that owns them, after ADR-004 approval)
```sql
-- users & auth (draft)
create table app.user_account (
  id uuid primary key default gen_random_uuid(),
  email citext not null unique,
  name text not null check (char_length(name) between 1 and 100),
  password_hash text not null,
  email_verified_at timestamptz,
  locale text not null default 'ar' check (locale in ('ar','en')),
  numerals text not null default 'latn' check (numerals in ('latn','arab')),
  theme text not null default 'system',
  time_zone text not null default 'Asia/Riyadh',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table app.session (
  id_hash bytea primary key, user_id uuid not null references app.user_account(id),
  created_at timestamptz not null default now(), last_seen_at timestamptz not null default now(),
  ip_coarse text, user_agent text, revoked_at timestamptz
);
create table app.auth_token (
  id uuid primary key default gen_random_uuid(), user_id uuid references app.user_account(id),
  purpose text not null check (purpose in ('verify','reset','email_change')),
  token_hash bytea not null unique, expires_at timestamptz not null, used_at timestamptz
);
-- tenancy (RLS policies per ADR-004, not written here)
create table app.workspace (
  id uuid primary key default gen_random_uuid(), name text not null, slug citext not null unique,
  audience text not null check (audience in ('own','clients')), market char(2) not null,
  default_locale text not null default 'ar', region_tag text not null default 'default',
  created_at timestamptz not null default now(), archived_at timestamptz
);
create table app.membership (
  workspace_id uuid not null references app.workspace(id), user_id uuid not null references app.user_account(id),
  role text not null check (role in ('owner','admin','editor','viewer')),
  primary key (workspace_id, user_id)
);
create table app.invite (... workspace_id, email citext, role, token_hash bytea unique, invited_by, expires_at, accepted_at, revoked_at);
create table app.site (... workspace_id, url text, domain_punycode text, display_name text, market char(2), archived_at);
create table app.audit_log (... append-only via trigger as validated in T0.2);
-- credits tables: defined by ADR-005 only.
```

## Merge gates applied to every task above
Every task in this backlog must pass the CI quality gates G1–G18 (as applicable) and the per-task Definition of Done in `engineering-standards-global.md` §3–4, plus the QA rubric (Part 4 §17, ≥ 9.0/10) and the security checklist (security-architecture.md §16). A task whose gate is not yet implemented (e.g. G12 visual regression before the gallery exists) lists it as "N/A — not yet enabled" with the task that will enable it. Gate-enabling order: G1–G9, G15 (exist/early) → G7, G8 in T0.10.1/T0.10.3 → G10, G11 in T0.10.5 → G12 in T0.10.5/T0.11.1 → G13 when marketing pages exist → G14, G16, G17 in a dedicated small CI task before T0.11.4 → G18 with the first DB migration task (after approval).

## Decisions applied 2026-12-03 (see decisions-2026-12-03.md)
- **MFA in P0:** T0.11.4 now also includes `/login/mfa` (TOTP, passkey, recovery code), the onboarding security step and the sensitive-action gate; T0.11.5 includes Settings → Security (TOTP setup, recovery codes, passkeys list) per Part 2 §10.15, against mocked contracts:
```yaml
POST /api/v1/auth/mfa/totp/enroll      res 200 {otpauthUrl, manualKey}        # secret shown once
POST /api/v1/auth/mfa/totp/confirm     req {code} res 200 {recoveryCodes: string[]}
POST /api/v1/auth/mfa/verify           req {method: totp|recovery, code} res 200 {next:"app"} | 401 {code:"auth.mfa_invalid"}
POST /api/v1/auth/passkeys/register/options | /register/verify | /login/options | /login/verify   # WebAuthn ceremonies
GET  /api/v1/me/passkeys  DELETE /api/v1/me/passkeys/{id}
POST /api/v1/me/mfa/recovery-codes/regenerate (step-up required)
```
Backend implementation stays inside the p0-spec auth task after approval (no T0.3 now).
- **Catalog:** T0.9 imports `catalog-seed/{ar,en}/*.json` (541 keys) into `packages/i18n/messages/`, creates `_meta` with `needsNativeReview`, and adds the placeholder locales as `null` files per global-user-copy-system.md §10.
- **ADR recommendations:** T0.10.1 may start after Othman approves ADR-D01/D06/D07 as recommended (Next.js + Tailwind + React Aria + Motion + next-intl).

## Animation acceptance criteria per task (motion-and-animation-spec.md)

| Task | Animation AC |
|---|---|
| T0.10.1 | `motion.json` tokens exactly per motion spec §2; lint rejects raw durations/curves |
| T0.10.5 | every component implements its §7 micro-interaction; gallery shows full/lite/reduced; `document.getAnimations()` empty under reduce (except allowed fades); no CLS from loading states |
| T0.10.6 | `useMotionTier`, `inlineOffset`, `useCountUp` with unit tests; S1 radar Canvas pauses offscreen/hidden; S3, S6, S9, S11 implemented; hero pause control; Motion lazy-loaded (bundle check) |
| T0.11.1 | View Transitions for route changes with fallback; RTL-mirrored slide directions; sidebar collapse with `spring.gentle` |
| T0.11.2 | S10 palette motion; selection highlight via shared layout |
| T0.11.3 | system page illustrations with reduced variants; 429 countdown ring |
| T0.11.4 / T0.11.5 | per-screen notes §8 P0; celebration once per milestone (persisted flag); credits count-up from previous value |
| T1.T* (trial) | free-trial page motion §8; radar retargets on goal chips; Lighthouse CLS/TBT budgets pass |

## P1 Free-trial tasks (after T0.11; not blocking P0) — spec: semrush-lp-teardown-and-trial-spec.md Part C
- **T1.T1 Signal theme tokens:** `packages/ui/tokens/themes/signal.json`, contrast gate on all pairs, theme switch (Signal default if Othman approves; Aurora stays as the GEO accent). AC: G8 green; screenshots in 4 variants.
- **T1.T2 Trial config & entitlements read API (display-only):** `packages/config/trial.ts` with TO_DECIDE values injected from env/config; UI reads trial status/credits from the API (ADR-005 owns the accounting). AC: no hard-coded numbers (test greps for literals in trial modules).
- **T1.T3 `/free-trial` landing page** (AR/EN, distraction-free, goal chips, FAQ, Proof empty state, hreflang). AC: Lighthouse budgets, axe clean, keys `trial.lp.*`.
- **T1.T4 Sign-up → first-value flow with `trial=1&goal=`** (trial starts at verification; prefilled site). AC: E2E median time-to-first-insight measured and logged.
- **T1.T5 In-app trial banner, meter, limit states, upgrade prompts, trial-ended read-only mode.** AC: max one prompt/session; never modal on login; read-only enforced server-side.
- **T1.T6 Trial emails** (welcome, midpoint, ending soon, ended, win-back opt-in only). AC: ICU plurals, RTL, unsubscribe on marketing ones.
- **T1.T7 Abuse prevention** (one trial per email/domain, disposable-email list, IP velocity, CAPTCHA threshold, admin flagged-trials view). AC: tests for each rule; privacy review note.
- **T1.T8 Funnel analytics** (events in Part C §C.7, consent-aware). AC: event schema tests; no PII in properties.

## Signature identity (signature-visual-identity-spec.md) — acceptance criteria added to existing tasks

| Task | Identity AC |
|---|---|
| T0.10.1 | add `themes/observatory.json` + `themes/signal.json` aliases; contrast gate covers night backgrounds (`#070A17`, `#0D1226`) with all text/focus pairs |
| T0.10.2 | fluid oversized Arabic display scale (`clamp`), bilingual lockup component; no letter-spacing/kashida on Arabic (lint/test) |
| T0.10.5 | components carry signature details (ring-tick active indicator, instrument-style toggles/sliders on React Aria semantics); **anti-template checklist** (§9) pasted in PR |
| T0.10.6 | `LivingSky` Canvas (P0 version: illustrative + setup constellation), `AstrolabeRing`, `EmptyScene`; tiers full/lite/reduced; loads after LCP; pause control |
| T0.11.1 | sidebar ring-tick indicator, constellation workspace glyph (deterministic, accessible name) |
| T0.11.5 | Today as "Tonight's sky" bento (hero tile 2×2 setup constellation with real progress; credits instrument gauge display-only) |
| All UI tasks | screenshots prove no banned pattern; empty states use `empty.*` scenes |

### P1 identity tasks (after T0.11, not blocking)
- **T1.V1 Moodboard sign-off:** produce 3 static boards (A/B/C) as SVG/PNG in `docs/design/moodboards/` from our tokens only; Othman picks (recommendation A). AC: contrast report for each board.
- **T1.V2 Wordmark & icon set:** kufic-inspired «رصد» + Latin wordmark (original drawing; licence clean), ~30 signature icons. AC: SVG optimized, RTL mirroring list, `LICENSES.md`.
- **T1.V3 Marketing Living Sky + scroll scenes** (home + free-trial) per §7 X1–X2. AC: LCP/CLS budgets pass, reduced/lite frames, "Illustration" label visible.
- **T1.V4 App live GEO pulse & observation log** (with P3 data). AC: values equal API data; text equivalents.

## Free-provider integration tasks (mcp-and-ai-integrations.md §7) — P1–P5, not blocking P0
- **T1.F1 Provider registry** (`packages/providers/registry/*`), zod schema, `TO_VERIFY` values, gate "enabled requires ToS review". AC: tests reject enabling without `tos.reviewedAt`.
- **T1.F2 Limiter + circuit breaker + router** (task-based; GEO runs never swap engines). AC: property tests on bucket math; router decision table test.
- **T1.F3 Health probes + `provider_health` table + admin registry screen.** AC: synthetic probe with fake providers; alert rules unit-tested.
- **T1.F4 Free utility adapters first:** Ollama (local), PSI/CrUX, Lighthouse worker, Wikipedia/Wikidata. AC: contract tests with recorded fixtures; UA/rate etiquette honored.
- **T2.F5 GSC + Bing Webmaster adapters** (OAuth/user keys). **T3.F6 GEO wave-1 adapters** (Gemini, OpenAI, Perplexity) + utility pool (Mistral, Groq, OpenRouter free). **T4.F7** Cohere/HF/Workers AI embeddings, GA4, IndexNow, Knowledge Graph. **T5.F8** Trends (if an official API is available), Cloudflare Radar, Tranco, DeepSeek/xAI. **T6.F9** Common Crawl link-discovery pipeline.
- Each provider task delivers a "keys needed" note for Othman. No keys in chat or repo.

## Dashboard & Super-Admin tasks — see dashboard-and-admin-control-spec.md §D (T1.D1–T2.D17, P1/P2, not blocking P0)

## Global access & instant language switching (global-market-and-i18n.md §9) — P0-adjacent for marketing, P1 app
- **T0.I1 Locale middleware** (cookie → prefix → Accept-Language → geo tie-break → fallback; bot-safe; Vary headers). AC: tests 9.7 #1–3, #5.
- **T0.I2 Switcher component** (React Aria Menu, native names, prefetch on hover/focus, same-path/state preservation, `PATCH /me`). AC: test 9.7 #4; axe clean; switch p75 < 300 ms after prefetch (perf test).
- **T1.I3 hreflang + sitemaps + localized-slug mapping via CMS links**; untranslated pages not generated. AC: sitemap validator in CI.
- **T1.I4 Currency/market defaults** from geo with a user override; digits/calendar prefs. AC: snapshot tests ar/en/fr.
- **T1.I5 Suggestion banner + i18n.* keys** in catalog-seed (ar/en filled; others null).
