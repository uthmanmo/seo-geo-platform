# Project state

## Current handoff, 2026-12-27

Code baseline before this change: `main` at `76b40085eabb2529e61efdb8fcd0645455bf783c` (through #454). See the [implementation inventory and remaining work-order map](reviews/implementation-inventory-2026-12-23.md) for what works, what's offline only and what needs a separate decision. The first-release audit view now shows the latest run only until paid entitlement is available, and readiness failures have local reference IDs. No release or deployment from these changes.

Next: continue approved, working code in dependency order. Keep staff role assignments/MFA, design approval, the controlled-domain rehearsal, paid entitlement, legal signup and external activation separate. A synthetic browser pass does not authorize a real rehearsal.

Admin Flags now uses an owner-only nullable staff role and requires current TOTP proof on the exact session in both app and database. No membership or role was added or backfilled. The page shows five code defaults only, no runtime settings or editor. Other admin pages keep their configured staff MFA behavior. Role assignees, live migration/activation and Arabic native review remain open. See [security review](security-reviews/staff-flag-read-roles.md).

P4 mock report builder: the existing synthetic audit preview now accepts a strict ordered selection of its two saved metrics. It retains the observation timestamp and partial notice, rejects unknown or repeated sections, and never replaces missing data with zero. No customer editor, storage, export, branding, paid access, provider or delivery.

Citation-linked recommendations: the offline rule now accepts a mapped page only on the audited hostname or one of its subdomains. Outside and lookalike hostnames cannot produce site recommendations, even if fixture findings match. The gap remains unmapped; ranking and source coverage are unchanged. No provider, storage, live data or UI was added.

MCP/API mock: the operation fixture can now list bounded issue counts for the latest audit via an injected, synthetic reader. Reads require `audit:read` and an exact site/workspace match; output has no sampled URL, run history, score, or private errors, and no-data is distinct from zero issues. No authenticated or network listener, API key, customer data, storage, plan change or deployment. [Security review](security-reviews/mcp-read-only-sites-fixture.md#optional-offline-latest-audit-issues-tool).

Paid audit history: after exact workspace membership and a current paid entitlement are checked, the existing audit page browses saved runs in five-row pages and opens selected completed reports read-only. Free stays latest-only, and the existing Pro/Agency comparison stays tied to the current result. No grant, cutoff, purge, export, import or deployment. Seven Arabic strings await review. See [security review](security-reviews/paid-audit-history-pagination.md).

Admin navigation now hides the Flags link unless the same verified staff role and current TOTP session pass the Flags read policy. The Flags route still verifies direct requests independently. Other admin links and access rules are unchanged; no migration, role or MFA setting was added or enabled.

The app layout now hands the command palette's empty-state text through unformatted, because the palette fills in the typed query on the client. Before this, the server formatter logged a formatting error on every signed-in render and the screen only worked because the error fallback returned the raw template. A guard test now fails if any literal message key with a placeholder is passed to the formatter. No copy, layout, design or catalog change.

Settings active sessions now show recognizable browser/platform names instead of raw User-Agent headers, with an unknown-device fallback. The exact current-session badge, last-active time and own-session access/revoke rules are unchanged. No location data or new catalog text.

Settings loads the three recovery-code control labels from their existing flattened catalog entries, so the approved English and Arabic text is used instead of untranslated key names. No catalog text, auth behavior or recovery data changes.

Settings can now sign out the current account's other active sessions after confirmation, keeping the exact validated session. Migration 0049 stamps revocation on existing rows and writes a count-only own-account audit event. No row deletion, new audit reader, external action, role or MFA change. [Security review](security-reviews/own-other-session-revocation.md).

Site display name: the add-site form now offers the optional display name that the approved design already specified and the catalog already carried ("Display name (optional)", unused until now). The name is trimmed, inner whitespace is collapsed and the 120-character database rule is checked in the service, so a bad name is the existing invalid error rather than a database error. The sites list and the site page title the site with that name and show the Unicode domain under it; a site that was never named still shows its domain once. The site page also offers a rename form built from the approved Edit and Save labels and the same name field; it writes the name for a live site only, and an empty value goes back to the domain. No migration, grant, permission, copy or activation change. Eleven new test cases, a migrated-database run of the rename path under RLS, and a synthetic local run on the built app in Arabic mobile.

Internationalised site names: a domain typed in Arabic, or any other non-ASCII script, is now accepted when a site is added. The one shared normalizer converts it to its ASCII (punycode) form, which is what the database stores and what the DNS TXT, file and meta checks use, so "مثال.السعودية" is stored as `xn--mgbh0fb.xn--mgberp4a5d4ar` and the challenge text still shows the exact ASCII record. The sites list, the Today list, the site page and the audit page show the Unicode form the owner typed, with automatic direction per label. The site service now re-exports the browser-safe normalizer instead of keeping a second copy, so the two cannot drift; a bare host with a `#fragment` is cut the same way in both. Nothing else changed: no new copy, permission, grant, migration, provider call, live data or deployment, and a non-ASCII host still has to be a plain host with a dot, with userinfo, spaces, IP addresses and single labels rejected. Twelve new test cases, plus a synthetic local run on the built app in Arabic mobile and English desktop. Arabic copy for this area is unchanged and its native review stays open.

The audit page now reads whether a running audit has a stored cancellation request. Refresh keeps showing its stopping status and no second Cancel button, without changing the worker, charge, paid history or write permissions. A terminal result takes precedence over the old URL notice.

## Prior engineering notes

Historical header (retained for reference, not the current task pointer):

> Status: T1.T6 trial emails CI is green (PR #32). T1.T8 trial funnel events are merged (PR #33). All of PR #22 to #33 are merged. T0.3 (database package) is merged (PR #35, `main` `8dd1d83f302e812d41c1d61a24669179b098c636`). ADR-004 and ADR-005 are accepted on branch `docs/adr-004-005-accept` (docs PR). Next: T0.4.

Staff MFA mechanism: the normal sign-in flow can record a successful TOTP factor on the exact new session. A server-side staff setting can require that evidence; recovery, password-only and older sessions give no privilege when the setting is on. No enrollment, user/role assignment or runtime setting changed. Fine-grained roles are still separate.

First-release audit entitlement source: an optional server-side expiring workspace record can unlock the existing bounded recent history and higher-tier comparison reads after the membership check. No records are supplied; missing, invalid or expired data keeps latest-only. The stored plan and credits are not permission or payment evidence. Full historical browsing, export and subscription provider integration remain separate.

Site ownership: the existing page explains when an expired challenge must be replaced, even on a return without a result notice. The obsolete proof instructions and Check control stay hidden; users with the normal owner/admin role can start a fresh check. No lifetime, permission, network or deployment change.

WO-X10 readiness correlation: the existing no-store readiness 503 now carries a server-generated `X-Request-Id` matching its local failure log. Same status, body and timeout; no request inputs or raw probe error become part of the reference/log. A failed log sink does not break the 503. No monitor, provider, external alert or release change.

First-release audit visibility: the existing Audit Results service reads only the latest run and does not query its history or comparison until an authoritative paid entitlement can be supplied. Stored workspace plan names are not proof of payment. The paid history/comparison readers and tests remain in code; no histories were deleted, access granted, billing changed or deployment made.

P1 manual audit progress: the existing worker records page check attempts after the first page and then every ten, while a run is still open and before the next attempt. The existing results page can show these persisted counts on refresh, without a percent or a zero placeholder. Failed checkpoint writes do not change the crawl outcome or accounting; final totals are unchanged. No migration, crawl activation or live run.

Site ownership re-verification: the existing Verify Again flow can accept a fresh challenge on a verified site. The site and challenge proof timestamps advance together, so the accepted proof remains unambiguous; reusing a timestamp cannot replace it. Pending first verification and archived refusal still apply. No periodic check, live proof lookup or release.

P1 audit start: the existing preview separates the listed plan page limit, last recorded charge and current balance. It no longer quotes the worker reservation or promises an instant low-balance failure. The worker checks credits when it runs. Stored-plan and worker-cap alignment still needs an agreed free/paid policy; no credit, queue or plan rules were changed. Four new Arabic strings await review, with approved prior strings retained.

Site ownership: the existing Check action binds a pending challenge to the exact displayed site and active workspace. Mismatched selections and archived sites are refused before any proof lookup or persistence. Existing matching DNS/file/meta-tag checks and result display do not change. No live proof check or deployment.

P1 audit cancellation: the existing Cancel Audit control now binds the run to the exact site shown and the active workspace before invoking the existing owner/admin cancellation function. A mismatched scope changes no run. No new action, migration, role, visual design or activation.

P1 audit results: the existing result and recent runs now use one ordered read. “What changed” compares the exact displayed completed audit to its preceding completed audit, even if another run completes before the comparison query. Same page, findings, credits and permissions; no new design, runtime flag or deployment.

Audit report groundwork: the offline preview model now rejects malformed saved snapshots, including absent coverage evidence and wrong date/count types, without filling missing values or throwing on a non-Date input. Explicit no-data and valid zero remain separate. No layout, export, customer data or new access path.

M6 listing checklist: fictional locations start unchecked, and a manual observation records an exact checked time. Older, replayed, malformed or unassigned observations do not replace the current check. This is not provider verification; draft reply handling and no-send boundaries are unchanged.

M6 backlink intake: the offline CSV fixture keeps query order and exact paths, normalizes host and Unicode encoding, and drops fragments. Inputs that require a path rewrite or contain invalid escapes are reported as rejected rather than silently moved inside the verified property. No fetch, disavow draft change, upload, provider or release.

Credit top-up groundwork: the offline fixture binds all verified event states to the exact synthetic order before classification, and only an exact paid state with valid economic evidence can yield a candidate. Unknown states stay unfulfilled. No checkout, processor, account, price, balance, credit expiry or release changed.

First-party history groundwork: the offline coverage fixture requires stored rows to name their actual report shape as well as property and revision. A mismatched or missing shape cannot be inferred from the provider name. Source day and gap semantics are unchanged. No import, provider, customer data, retention policy or release.

Free readiness form groundwork: the unmounted fixture now projects failures onto fixed outcome codes instead of returning checker data. Unexpected failure codes map to unavailable, with no extra diagnostics. No URL policy, result score, route, provider, data storage or release changed.

Enterprise SSO groundwork: offline eligibility requires the fixture's independently selected workspace, even when configuration, state, link and member records agree with each other. Missing step-up evidence fails closed. No provider, callback, link, session, storage or release change.

Looker audit export groundwork: a v1 data dictionary now records the tested CSV fields, snapshot grain, null-versus-zero semantics, and manual import duplication warning. It describes the existing offline contract, not a live export or Google connection. See [CSV v1](product/specs/looker-audit-csv-v1.md).

Tracked SEO share of voice groundwork: the offline trend comparison requires identical cohort IDs, revisions, normalized keyword definitions and observed keyword subsets, plus chronological dates and defined shares. Equal coverage counts are insufficient when observed keywords differ. No ranking source, curve, threshold, UI or release change.

Keyword Cannibalization groundwork: the offline detector now requires both query windows to match the same independently selected workspace and site, even if the windows agree on a host and cohort. Mismatches return no trace. This is not a membership check or permission grant; no ingestion, persistence, dashboard, threshold change or release.

Internal linking URL handling: the static fixture accepts only same-origin HTTPS web URLs with valid percent escapes. Object URLs do not count as a base or destination even when they report the same origin. Relative HTTPS links still resolve against the recorded page or base, and fragments do not create additional edges. No crawler, provider or page behavior changed.

Internal linking groundwork: an absent link target is labeled missing only in a complete static snapshot. If source material or coverage is incomplete, it is labeled unknown crawl coverage; known excluded targets and known targets of unknown eligibility stay separate. No crawler, page or CMS write changed.

Content decline groundwork: the offline fixture can add same-calendar prior-year context only when exact scope, source lineage, timezone and complete equal-length evidence agree. Leap-day mismatch or missing data omits the comparison. The adjacent-window signal is unchanged; no new threshold, cause claim, data connection, alert or release.

Schema builder groundwork: the local JSON-LD generator preserves Arabic labels and serializes same-host Arabic page paths as UTF-8 percent escapes once. The raw and serialized forms bind to the same breadcrumb destination and evidence. Malformed escapes, path rewrites, and oversized serialized URLs are rejected. No form, installation, external validator or release change.

Customer sitemap groundwork: the local generator excludes malformed percent escapes and preserves valid escapes as entered. Tests cover the 2,048-character `<loc>` exclusion, the 1,000-row fixture cap, and refusal rather than truncation when escaped XML exceeds the byte cap. No UI, provider, audit-backed input or submission change.

WO-X19 support/incident handoff: the support runbook now leads with email-only support on business days, no fixed SLA and no configured address. It distinguishes session or ownership troubleshooting, audit/ledger state and incident escalation. Draft response windows are retained as historical only. No staffed drill, host, inbox or external notice was set up.

First-audit evidence: a test-only private-preview checklist requires distinct hosting access and denial receipts, plus application readiness and signed-in receipts, all for one build and environment. This is a synthetic completeness check, not a hosted result or approval. Real rehearsal and go-live gates remain separate.

WO-X08 unsubscribe groundwork: an offline win-back decision requires the one-click POST field, fictional verified proof and one current consent snapshot for the same recipient and stream. It proposes suppression against the observed consent revision or returns a no-op; it changes nothing. No endpoint, token issuance, stored consent, delivery, header change or release. See [review](security-reviews/winback-unsubscribe-fixture.md).

WO-X10 worker logging: the runtime queue error listener writes one fixed local event without inspecting or logging the error payload. The listener still absorbs a log-sink failure. No queue configuration, job payload, retry, install or monitoring change.

WO-X10 readiness logging: the existing readiness endpoint keeps its no-store 200/503 bodies and timeout. Local logs now carry only `probe_failed` or `probe_timeout`, not a driver error object or message. Request correlation is still an unmounted fixture; no host, monitor, alert or provider was connected.

WO-X16 Arabic review tooling: the opt-in, read-only integrity report identifies malformed CSV records and repeated IDs or catalog keys without printing copy or notes. Four synthetic tests pass. The existing sheet has one malformed record and one duplicate ID group; no verdict, string, locale or native-review flag was changed. See [the review sheet guide](reviews/arabic-review.md).

Admin Jobs: the existing aggregate-count read now uses the same verified session that passed the staff check, with no second page session lookup. The database repeats its existing check. No new data, permissions, UI controls or migration. Flags remains an offline read policy until a trusted role source and staff MFA are settled.

Admin Flags: an unmounted read contract returns only five explicitly reviewed code defaults to a verified session with a matching assignment for Super-Admin, Ops Admin, Analyst or Security Officer. Tested with synthetic assignments. The existing staff membership check does not prove any fine-grained role, so the page remains a shell until a trusted role lookup and its tests are added. No deployed-state report, targeting, mutation or flag change. See [security review](security-reviews/admin-flag-defaults.md).

Admin Workspaces: staff with a verified session can read the name, slug and role of workspaces they already belong to. Reuses tenant-scoped reads with no new grants or account actions. Fleet-wide admin and all workspace controls are still open. Three new Arabic strings await review. See [security review](security-reviews/admin-workspaces-member-overview.md).

Arabic review: the owner approved the 190 catalog strings still marked `pending owner review` in one batch on 2026-12-16. Their verdicts are `ok` with the batch provenance in the notes; the Arabic text itself is unchanged. Batch approval, not a line-by-line proofread, so `ARABIC_NEEDS_NATIVE_REVIEW` stays `true` and the review sheet tracks the remaining state.

First release, verified-site audit: the local audit proof now also rehearses the meta-tag ownership method. The browser challenge form is driven with `meta_tag` selected, then the injected verifier refuses a homepage without the tag (`not_found`) and a tag with different content (`mismatch`), and verifies the exact tag served from a scratch fixture file. No network, runtime or policy change; the `dns_txt` and `html_file` variants still pass unchanged.

Site ownership: the in-process meta-tag test invokes the real Check action and verifier against synthetic HTML and fake persistence, asserting three proof outcomes and no HTTP read or persistence write for finalized challenges. No browser click, network or database is exercised by that test.

Site ownership: the same in-process Check-action suite now covers verification by uploaded file. It asserts the exact proof URL and the missing, wrong and matching proof outcomes sent to persistence and shown via redirect. No browser click, HTTP request, database or runtime change.

Synthetic staging: the existing built-app loopback check now asserts the production signup page shows the closed message, no signup form and a login link in English and Arabic. The flag is set only on the local test child; no new service, database, writes to product data, external request or artifact is added.

Weekly audit integration test: anchor the mark and same-week replay to the database UTC day so the not-due assertion does not expire. No scheduling, database migration, flag or runtime change.

P1-05 audit results: apply the saved digit style to progress and history counts, report totals, the health ring and finding counts. Display only; stored counts, audit and credit behavior, and release gates are unchanged.

P1-05 audit comparison: new and resolved findings use the same localized labels as the report, including HTTP status, fetch failure, and unknown-code fallbacks. No changes to audit data, comparison counts, or release gates.

P1-05 comparison copy: label findings seen in only one of the two audits without claiming a fix or a newly introduced problem. Comparison counts and crawl behavior are unchanged; Arabic wording awaits native review.

Site ownership recheck: offline 90-day and proof-loss signal decisions with a fixture clock, stale and wrong-site result rejection, and temporary failure distinct from missing proof. No scheduler, lookup or status mutation. Next: stage an offline read-only MCP fixture contract; keep real auth and activation separate.

MCP list-sites: unmounted read-only fixture rejects missing scope, cross-workspace requests and mixed-tenant results; no MCP transport, live authentication, provider or deployment. Next: stage offline reporting or evaluation contracts without real customer or provider data.

M6 review management: authorized first fictional checklist and manual draft review slice. Exact workspace/site/location assignment and draft revision checks; no provider, route, send or release.

M6 Business Profile: the first unmounted fictional read-only location aggregate checks workspace, site, location, owner and grant revision. It withholds denied, revoked, stopped or stale data and preserves measured zero. No provider request, credential, action, schedule or launch change.

Social toolkit: a fictional in-memory workspace/campaign desk accepts bounded EN/AR drafts and binds manual review handoff or a request for changes to the exact revision. A rewrite clears the prior review state and feedback. No connected platform, publishing method, export, route or storage.

Social content generator: deterministic EN/AR post and short script suggestions accept allowlisted fictional briefs only, with a missing-evidence slot instead of invented claims. No model, editing UI, storage, copy, publish or release changes.

Google Ads diagnostics: unmounted fictional account evidence distinguishes reported disapproval, settled spend with exactly zero conversions, attribution lag and unavailable data. The synthetic report must also match a pinned rule version, conversion set and lookback before yielding findings. No credentials, live reads, suggestions to change bids, writes, spending or release changes.

Market traffic: unmounted fictional bands preserve source and range labels, reject wrong workspace or segment, and withhold stale or uncovered estimates rather than filling with zero. Adjacent fictional months can be compared only at the same scope and revision. Touching or overlapping bands leave direction indeterminate; missing or incompatible evidence is not comparable. Verified first-party analytics are separate. No data provider, license, benchmark, UI, export or release.

Competitive advertising research: unmounted fictional manual notes bind author, workspace, site, date and observation context. Source links are inert, with no account reads, scraping, bids, spend, performance claims or customer surface. The five fictional starting slices are now implemented; the next release checkpoint remains the isolated ownership and audit rehearsal after hosting, cost and exact scope are settled.

M6 offline review target: equal display revision numbers do not make drafts interchangeable across locations or after rebuilding a desk. The current exact draft object is bound by an in-memory identity; no route, persistence or send.

First release, verified-site audit: extended the local browser proof to start with a pending fictional site, verify its synthetic DNS TXT challenge with the real verifier and tenant-scoped store, and use one real dispatch pass before asserting the worker result and test credits. No live DNS, crawl, provider, scheduler, or release change. The local browser submits the ownership challenge form and checks its displayed instructions against the stored pending challenge. The isolated DNS variant presses the actual browser Check button: missing TXT is recorded as failed with audit still blocked, then a new challenge with its exact loopback TXT proves ownership before the single fixture dispatch. The file variant still checks through the injected verifier and tenant store. No external DNS or product runtime/policy changes. The file-proof rehearsal (`AUDIT_PROOF_METHOD=html_file`) also rejects missing and incorrect proof before accepting the exact file from a scratch fixture directory, with no outbound HTTP or DNS. The same fixture result is now asserted in English and Arabic at desktop and mobile widths, including direction, localized labels, totals and no document overflow. The local proof also confirms that a signed-out visitor is sent to sign-in and a signed-in nonmember cannot access a completed audit result. The [private owned-site rehearsal checklist](runbooks/owned-site-audit-rehearsal.md) records the next gates. No activation is approved.

First-party history coverage: an offline fixture composes trusted audit and Google reads into per-source coverage states (no connection, provider unavailable, importing, not yet observed, stale, partial, ready). Measured zeros stay observations, missing days stay listed gaps, and a property or revision switch refuses to splice lineages. Tenant-mismatched facts fail closed on top of the existing RLS reads. No table, route, provider, import job, persistence or entitlement change. Next: owner decisions on retention and provider activation before any mounted history or export surface; the offline groundwork is complete.

MCP offline message exercise: `tools/list` and `tools/call` shape for only `rasad_list_sites`, against a synthetic read callback. No session, auth, SDK dependency, network listener or endpoint.

P4 client report: offline Arabic/English audit preview data model keeps verified stored totals, distinguishes empty from unavailable or invalid data, and marks truncated finding details. No render, export, schedule, access, or credit changes. Next: offline GEO evaluation harness on fixture inputs only.

P4-04 report layout: local-only synthetic Arabic/English HTML preview preserves zero counts and labels missing, invalid and partial data. Browser pixels inspected for RTL mobile and LTR desktop. No customer surface, export or schedule.

GEO P3-05 evaluation: offline binary counting and precision/recall/F1 mechanics with fixture inputs only. No collected answers, gold labels, accuracy claim or release threshold. Next: check internal analytics privacy boundary without collecting events.

GEO P3-05 evaluation label workflow: a synthetic mention label needs two distinct fixture reviewers, with a third deciding disagreements. Cross-case, stale-revision and duplicate-reviewer evidence is refused. No collected answers, human review evidence, headline metrics or release.

X20 internal analytics: staged a property-free offline milestone fixture that rejects extra fields and free text. No collection, storage, analytics vendor or dashboard. Next: review which remaining offline items can proceed without owner or provider setup.

Free AI readiness form: staged the offline submission and result-state contract; no public form, transport, numeric readiness output, flag change or external lookup. Next: check the remaining offline erasure/backup proof without live deletion or restore.

X05 erasure: offline, account-bound review-only intake fixture distinguishes exact replay from other-account or unconfirmed requests. No route, request creation, state changes or deletion. Next: back up only with approved storage and owner-held key; keep real erasure and customer-facing release gated.

ADR-011 backups: the existing synthetic encryption test now proves a different recipient cannot decrypt or receive fixture plaintext. No real key, account, schedule or upload. Actual PostgreSQL encrypted restore and off-host storage remain separate operational gates.

X03 signup protection: offline challenge-result classification tests cover matching signup action and hostname, reject missing or wrong evidence, and preserve closed signup. No provider adapter, accounts, real verification or release. Remaining release items need their individual decisions and checks.

Combined Schema and sitemap journey: local test-only regression now uses the actual session validator over an isolated database and verifies logout and archived-site refusal. No app route or deployment. Next checkpoint: secure private preview scope and app transport review; the shared alias remains untouched.

ADR-011 restore drill: validate an authenticated encrypted round trip of a genuine custom-format PostgreSQL dump of synthetic rows before restoring into a separate CI database. Production storage, owner keys and restore are unchanged.

ADR-011 offline restore review: a synthetic candidate is withheld if independent erasure evidence is missing, incomplete, stale or out of scope, or if the candidate contains a record covered by that evidence. A matching candidate can only be handed to review. No source of authority, persistence, restore, erasure or release change.

ADR-011 offline retention review: a synthetic inventory exercises the configured 14-day cutoff and withholds candidates on incomplete, ambiguous or wrong-scope evidence. No storage list, deletion path, policy activation or job.

WO-X08 win-back suppression: synthetic render review requires one matching current opt-in. Missing, stale, ambiguous or opted-out evidence renders nothing. No route, suppression store, mail delivery, or provider setup.

WO-X14 branch protection snapshot: the active default-branch ruleset requires PRs and `checks`, and blocks force pushes and branch deletion. `browser-e2e` and conversation resolution are not required by that ruleset. See `docs/reviews/main-ruleset-2026-12-12.md`. No settings changed.

Search Console: offline daily request description keeps the selected property, exact HTTPS page prefix and Pacific calendar date window bound together. No provider calls, credentials, decoding, storage or activation.

Search Console offline decode: page-aggregation evidence, valid unique Pacific dates and integer clicks are checked; absent days stay missing, measured zero survives. No provider call, persistence, sync or release.

Search Console daily report composition: inject a fixture response, require the same current tenant/site/property revision before and after the read, and pass scoped clicks to the candidate validator. No transport, report writer or activation.

Search Console fixture DB parity: the existing isolated Google journey runs for GA4 and GSC, verifying zero, sparse coverage, replay, tenant isolation and disconnect/reselection rejection. No live writer or corrections.

Ownership recheck: an unmounted fixture can examine previously accepted proof without the original submission deadline. Manual challenge expiry is unchanged. No network wiring, job, or ownership mutation.

Ownership recheck proof snapshot: isolated PostgreSQL fixture reads only matching accepted-proof metadata inside tenant scope. Newer pending challenges cannot replace it, ambiguous records fail closed, and no token is returned. No job, migration, or status write.

Ownership recheck stale-observation regression: seed a newer accepted proof and verify the original observation is no longer current while the new verified state is unchanged. Read-only fixture; any future conditional write must recheck the proof atomically. Retry, escalation, and loss policy remain open.

Ownership loss confirmation: the approved two definitive missing-proof checks at least 24 hours apart are modeled offline. Failures and timeouts do not count. No runtime job, notification, lookup or status write.

Ownership loss write race: a test-only conditional update waits on the same PostgreSQL site row and refuses its stale proof after a fresh acceptance commits. No runtime writer, migration, lookup, job, or notification.

WO-X10 readiness correlation: an unmounted fixture ties a fixed failure response to one local log with a server-generated request ID, and omits raw probe errors. No route, provider, alert, staging or release change.

WO-X19 local tabletop: simulated database unavailability in the health helpers, then verified readiness recovery while liveness stayed up. The unmounted correlation fixture was exercised separately as an incident reference. No staging drill, status page, alert, support commitment or release.

Marketing home v3 follow-up: clip the animated radar sweep within its visual frame so it does not widen mobile pages. The browser width test now checks the sweep at a fixed 45-degree angle in both languages.

Internal gap specs batch 1: GA4 connection, first-party history and Looker Studio CSV export are specified in `docs/product/specs/`. No Google access, release flags or deployment in this batch.

Internal gap specs batch 2: keyword cannibalization signals, tracked-set SEO share of voice and enterprise SSO. These mark future release gates, not feature availability; no implementation or provider setup in this batch.

Internal gap specs batch 3: traffic/market, social, ads research and listings/reviews are decision memos only; no coding approved. The first-party analytics and no-auto-publish rules still apply.

Internal gap specs batch 4: schema builder, sitemap generator and manual submission guide, internal linking and content decline monitor. No code, crawl, provider call or deployment.

Internal gap specs batch 5: social content generator, Google Business Profile actions and Google Ads diagnostics are held for separate decisions. No integration, ads spending, publication or coding is approved in this batch.

Internal gap specs batch 6: one-off credit packs and M6 bulk link/disavow review. No payment, provider access, crawler, disavow submission or release action.

M2 Google integrations: the offline GSC/GA4 connection contract and both false flags are ready for fixture review. Not mounted; no property selection, persistent store, sync, account setup or real API adapter.

M2 Google property selection: fixture-only site/property matching, stale-inventory rejection and disconnect revision rules. No store, route, Google API, credential or deployment.

M2 pending Google state: additive migration source with local/CI-only verification, actor-bound RLS and single consumption. Not applied to preview or production. No product route uses it.

M2 pending Google state adapter: parameterized store operations exercise the auth contract shape in the non-superuser test DB. No routes or providers use it.

M2 Google selected-connection storage: additive migration source with verified host, encrypted grant column and private revisioned state. Synthetic local/CI only; no deployed migration or read/write integration route.

M2 Google grant handling: unmounted property/revision-bound encryption and expected-revision SQL writes. No app route or real credentials; both flags remain false.

M2 offline Google selection ticket: binds temporary property inventory to the exact encrypted grant and active manager/session context. Not a route or connected integration.

M2 offline Google selection composition: synthetic callback-to-inventory-to-selection flow uses private drafts and expected-revision writes. No route, draft DB adapter or provider transport.

Public footer: the product column links to the existing labelled sample report, and the logo returns to the same-language home. No signup, crawler or release flag changes.

Public legal review: Terms, Privacy and Contact now have same-language English and Arabic review copy. Original owner draft preserved; official data and counsel review are still required. The approval flag, signup gate and crawler off disclosure are unchanged.

Marketing motion foundation: one-time, progressively enhanced heading and card reveals on home, pricing and MCP. No dependency, reorder, release or data change.

Marketing motion review candidate accepted: a decorative Prism signal animates alongside the home audit form, with deeper one-time home reveals and pointer-only card depth. No dependency, content, signup, release or flag change. Alias deployment needs separate exact-SHA approval.

Marketing walkthrough: three selectable fictional views illustrate audit findings, rank trends and AI mentions. No site scan, search-provider request or AI call.

M2 private Google selection drafts: migration source and immutable handle adapter for synthetic DB tests. No deployed database changes, routes, provider calls or flags.

M2 guarded Google connect CAS: offline HTTPS-only write path with current session, role, verified host, expiry and revision checks. No route or live migration.

M2 Google HTTP boundary: unmounted begin/callback/select handlers exercise same-origin POST checks, bound identities, response allowlists and no-store fixture paths. No Next.js route or live integration.

M2 Google assembly: the unmounted server composition connects verified Rasad cookie sessions and manager/site lookup to pending state, private drafts and guarded writes. Tested with synthetic provider responses and isolated PostgreSQL only.

Owner roadmap decision: M6 adds review management and approval-gated Google Business Profile. Social tools and generation are deferred; Google Ads diagnostics are deferred until Google integration and payments prove out. See `docs/product/owner-decisions-2026-12-10-local-social-ads.md`. Docs only; no public availability or external action.

M2 saved Google report boundary: fixture-only read of daily first-party aggregates, gated by current site/connection and revision, with exact origin/hostname filters and distinct clicks and sessions. No adapter, sync, tokens, provider network or route.

M2 Google status metadata: unmounted database read for owner/admin with an active Rasad session and a currently verified site. Returns only status and revision; no grant, property picker, dates or provider network.

M2 guarded local Google disconnect: only the verified site manager with an active session and current revision can change status. The stored property/grant and past data are retained; no provider revocation, route, or live migration.

M2 synthetic Google daily snapshot storage: schema source for typed site-scoped aggregates. Current verified connection required for member reads; no credential/label exposure, ingestion writer, route, or live migration.

M2 saved Google aggregate adapter: a bounded metadata-only read of stored daily rows through the authorized member and session. Preserves measured zero and marks gaps partial; no runtime caller, write, sync, route or release.

M2 unmounted saved Google report service reads only existing daily aggregates for a verified session and member. Resolves and rechecks the current revision; no Google transport, live migration, routes or sync.

M2 Google report candidate validation: pure fixture contract checks provider, current revision, tenant, exact site filter, dates, timezone and provider-specific metrics. No writer, route, transport, sync or deployment.

M2 isolated Google snapshot fixture writer: lock the current verified connection and insert untouched days; identical replays do nothing; conflicting rows roll back the batch. Not exported or wired to runtime. No correction, upsert, live DB, transport, route or deployment.

M2 GA4 report request contract: unmounted request builder fixes the exact verified HTTPS host and Organic Search channel, bounds dates and separates safe failure classes. Synthetic only; next offline slice is response decoding and quality metadata, not transport or correction semantics.

M2 GA4 fixture report decoder: accept only expected headers and bounded unique property-calendar days, preserve zero and key-event counts, and expose safe partial-quality labels without raw provider metadata. No writer, network, scheduling or new flags.

M2 GA4 fixture property inventory: bounded synthetic account summary pages produce only property IDs and labels; reject invalid, incomplete or repeated pagination. No provider transport or runtime wiring. Next offline slice: verify request/decoder/validation against the same revision in one fixture workflow.

M2 GA4 fixture fulfillment: exact request to sanitized decoded rows to revision-scoped candidate now runs as one offline workflow. It declines stale or disconnected replies and returns no candidate for empty data. No runtime, storage, flags or transport. An isolated persistence journey verifies insert-once replay, tenant isolation, sparse property-calendar data, and rejection after disconnect or property switch. The store preserves coarse quality only. Next: first-party-history groundwork, with no provider activation.

## Done

- Setup: AGENTS.md, docs/00-master.md, docs/p0-spec.md, docs/STATE.md.
- T0.1: monorepo, strict TypeScript, ESLint, Prettier, husky, secret scan, layering lint rule, minimal CI, ADR-001. Merged PR #1 (`60b2976`).
- T0.2: env validation (Zod), `.env.example`, `FileEmailProvider`, embedded Postgres via `pnpm db:dev`, CI PostgreSQL 18.7 service container, ADR-002. Merged PR #2 (`a5106a2`).
- T-DOCS: documentation set under `docs/`. Index: `docs/README.md`. Merged PR #5 (`1451047`).
- T0.9: Arabic and English email templates, HTML and text parts, `FileEmailProvider` previews, ADR-006. Merged PR #6 (`98f67d6`).
- T0.4 (branch `t0-4-crypto-safefetch`, not merged): `packages/core/src/crypto` (AES-256-GCM, versioned key id, rotation, AAD) and `packages/core/src/net` (safe-fetch, SSRF suite). Security review: `docs/security-reviews/t0-4.md`.
- T0.3 (merged, PR #35): `packages/db` with Drizzle 0.45.4 and drizzle-kit 0.31.11, migrations 0000 to 0002 (spec section 5 tables, ledger integrity, RLS, roles, eight SECURITY DEFINER auth functions), ledger config in `packages/config/ledger.ts`, ADR-007, restore drill in CI, `docs/runbooks/database-migrations.md`.
- T0.10.1–T0.10.6: tokens, RTL shell, 541-key catalogs, Arabic normalization, component kit, CSS/canvas motion. Merged PRs #7, #8, #10–#13.
- T0.11.1–T0.11.5: app frame, command palette, system pages, mocked auth, display-only workspace screens. Merged PRs #14–#18 (`e1c664b`).

## Historical task log (not the current handoff)

T0.I1: locale middleware. Unprefixed paths redirect with the saved cookie, then Accept-Language, then a geo tie-break. An explicit `/ar` or `/en` prefix is never redirected. Known crawlers are not redirected. The suggestion banner is a later task.

T0.I2: language switcher in the locale header and the app top bar. It keeps the path, query, and hash, sets `NEXT_LOCALE`, and calls `PATCH /api/me` only when the viewer is signed in. Native names come from `Intl.DisplayNames`. There are no flags.

T1.T3: `/{locale}/free-trial`. The hero uses the night scene. Goal chips link to signup with `trial=1` and a goal. The trial length shown is the decided 7 days. Proof stays empty. FAQ, “what you get”, and “how it works” are not on the page because those sentences are not in the catalog.

T1.D1: filter bar, bulk bar, and audit trail for the sites screen. Filters live in the URL. A viewer does not get archive. The audit line is a display string, not a new log writer.

T1.D9: Super-Admin shell for users, workspaces, flags, jobs, and the audit title. `?staff=1` is required or the route is not found. A lock action stays disabled until a reason is entered. This is not staff SSO, a separate subdomain, or a two-person approval service.

T1.T5: the app shell can show a dismissible trial banner, but only when `getTrialState()` returns data. It returns null today, so the banner is hidden. The banner does not add or subtract the values it receives. "See plans" links to the free-trial page because a plans page is not built.

T1.I5: when `NEXT_LOCALE` differs from the page prefix, a suggestion banner offers Switch or Stay. Stay hides it for the session and does not change the saved preference. Switch rewrites only the locale prefix. The page itself is not redirected.

T1.T4: signup reads `trial=1` and a known goal (`google`, `maps`, `ai`, `health`). It shows the catalog label and still returns the same verification response. The trial does not start here. Verification is still a mock.

Marketing home: the locale root uses the night scene, the catalog sentence for how Google and AI see the business, and the brand lockup. Both calls to action go to signup. A separate free-trial route is not on this branch.

T1.T2: `packages/config/trial.ts` reads proposed limits from `trial.defaults.json` and optional env overrides. The module source has no numeric literals. `includedCredits` stays `derived`. `trialCreditLabel` returns the API string. Length of 7 days is the decided default in the JSON file. The other limits are still proposed.

T1.T6: welcome, midpoint, ending-soon, ended, and win-back emails. Bodies use the catalog subject plus the shared greeting. There is no invented insight. Ending-soon prints the day count it is given. Win-back requires marketing opt-in and an unsubscribe link. Arabic catalog copy still needs native-speaker review.

T1.T8: a parser for the trial funnel event names. Properties must be scalars on the allowlist. Email, IP, name, and other personal fields are rejected. Nothing is sent to an analytics vendor.

## How to run

```sh
pnpm install --frozen-lockfile
pnpm lint && pnpm typecheck && pnpm test
pnpm db:dev                      # embedded PostgreSQL 18 on 127.0.0.1:54320, data in ./tmp/pgdata
pnpm --filter @seo-geo/core check-env   # app boot guard: exits 1 on a bad environment
pnpm email:preview               # sample emails in ./tmp/mail (HTML + text)
pnpm --filter @seo-geo/ui contrast      # WCAG AA gate for palette v2
pnpm --filter @seo-geo/ui build:tokens  # write packages/ui/dist-css/tokens.css (gitignored)
pnpm prepush                     # REQUIRED before every push: secret scan (staged diff + full history)
```

Copy `.env.example` to `.env` for local values (git-ignored). Dev emails are written to files by `FileEmailProvider` (default folder `./tmp/mail`).

## Rules added by the owner (2026-12-03)

- Git hooks do not run in this environment. Before every push run `pnpm prepush` and paste its output. Never push if it fails. Never write real secrets into any file, log or commit. (AGENTS.md rule 16 and addendum item 9.)
- Dependencies: exact pins, versions shown to the owner before pinning, none newer than 14 days (no exceptions).
- Deletions of project files need the owner's approval; every deletion or overwrite is reported.
- Credits UI stays display-only from API values. T0.3 is merged (PR #35). ADR-004 and ADR-005 are accepted by the docs PR (branch `docs/adr-004-005-accept`); the ledger is built in T0.7.
- Statements marked TO VERIFY stay unverified. Do not invent prices, quotas, or statistics.
- Arabic user-facing copy needs native-speaker review before it is treated as final. The imported catalog seed is flagged for that review. This does not block P0.

## Decisions

- ADR-001: tooling and monorepo choices.
- ADR-002: embedded PostgreSQL (dev only) vs CI service container `postgres:18.7` (authority for RLS). Embedded build 18.6.0-beta.19, UTF8 plus ICU `ar` collation in both.
- ADR-004 (RLS) and ADR-005 (ledger math) remain PROPOSED. No migrations until the owner approves them.
- ADR-006: email templates are dependency-free TypeScript functions. React Email and MJML were not added.
- O1: dark `danger` text `#FF6B7D`, dark `warning-text` `#E8B15A`. Light hexes unchanged.
- O2: locale negotiation is saved preference (user, then cookie), then URL, then Accept-Language. Geo only breaks a tie.
- O3: `ARABIC_NEEDS_NATIVE_REVIEW` stays true.
- O4: P0 motion is CSS and canvas. The Motion package is deferred.
- O5: password minimum 12 is provisional and still TO VERIFY.
- Logged in `docs/product/decisions-2026-12-03.md` and `docs/product/decisions-addendum-2026-12-03.md`.

## Known issues

- Branch protection is not available through the repo token (and likely not on this plan): follow "PR, merge only when CI is green" by discipline.
- TypeScript 7 is not used until typescript-eslint supports it.
- `embedded-postgres` is a beta package from one maintainer without npm provenance (devDependency only).
- Supabase PostgreSQL 18 availability is TO VERIFY (see ADR-002).
- Dependabot pull requests are not part of this work. Do not rewrite those branches.
- Email catalog Arabic is a seed and needs native-speaker review. The Part 3 reset footnote adds a short "you can ignore this email" clause that the seed omits; the template uses the seed.
- Invite message limit of 500 characters is a local guard, TO VERIFY against the final product limit.
- Digest unsubscribe URL (`/email/unsubscribe`) is a link only. There is no route yet.
- Tailwind and stylelint are not installed. Logical CSS is enforced by `scripts/logical-css.mjs`.
- `?staff=1` on admin jobs is a screen fixture, not an authorization check.
- Signup and login handlers are mocks. They must not be mounted as the production auth API.
- Switch time under 300 ms p75 on 4G is TO VERIFY. This task only checks that hover prefetches the other locale.

## T0.5 authentication (branch t0-5-auth, in review)

`packages/auth`: signup, email verification, login, sessions, logout, reset, Google OAuth behind a mocked provider, framework-neutral HTTP handlers. Migration 0003 adds 6 auth functions (14 total). ADR-008 records the sessions/tokens exception to the no hand-rolled auth rule. Security review: `docs/security-reviews/t0-5.md`. Not mounted in Next.js (T0.11). Real Google, real mail, shared throttle store (T0.12) and the breached-password source are UNVERIFIED or deferred.

## T0.6 workspaces, roles, invites (branch t0-6-workspaces, in review)

`packages/tenancy`: `withMember`/`requireMember` guard (one transaction: set user, read own membership, check role, set workspace), `WorkspaceService` (create, list, members, role change, remove/leave, invite, accept, revoke). Migration 0004 enforces roles in the database: memberships write policies by role, only the role column updatable, last-owner trigger with a workspace row lock, invite functions (create, list, revoke, accept), and the generic token functions no longer touch invites. Workspace insert uses an app-supplied id and no RETURNING. Security review: `docs/security-reviews/t0-6.md`.

Open items: no route-level lint that every tenant route calls the guard (no routes exist yet, T0.11); member list has user ids only, no names (needs a definer function); pending invite cap 50, invite TTL 7 days and reserved slugs are TO VERIFY; ADR-004 text still describes the older memberships policies (needs its own ADR PR); no per-user workspace limit; no rate limit on invite accepts or invites per actor; invite mail locale defaults to Arabic and the Arabic copy still needs native review.

## T0.7 credits ledger service (branch t0-7-ledger, in review)

`packages/credits`: `Ledger` with grant, purchase, adjust (positive only, reason required), reserve, commit (partial commits release the difference), release, expire, `expireStale` (the expiry job body), refund (capped by the charge), balance and reservedTotal. One transaction per operation, serialized per workspace with `pg_advisory_xact_lock`, idempotency keys with a stored fingerprint (replay returns the original, a different request with the same key is a conflict). Migration 0005 adds `ledger_expired_reservations(limit)` (ids only) for the job. `withSystemWorkspace` was added to `@seo-geo/tenancy` for system actors. Security review: `docs/security-reviews/t0-7.md`.

Open items: who may call grant/purchase/adjust (platform staff role) is a T0.11/T0.12 decision, the service only requires an actor id and writes an audit row; `ledger_expired_reservations` lets any app_user session list overdue reservation ids across workspaces (ids only); balance is a sum, no cached balance; no per-workspace rate limit on reserves.

## T0.8 job queue and worker (branch t0-8-worker, in review)

pg-boss 12.38.2 (newest version older than 14 days when chosen). `packages/jobs`: `installQueues` (owner role only: pg-boss schema install, queue creation with retry/backoff/dead-letter, DML grants to `app_user`), `createBoss` (runtime, never installs or migrates), `registerWorkers` (test job, `credits.expire-stale` handler scheduled every 5 minutes per ADR-005), `getJobOverview` (read-only counts per queue and state). `apps/worker`: `startWorker` plus a `main.ts` entry. Migration 0006 creates the `pgboss` schema owned by `app_owner` with default privileges for `app_user`. The admin jobs page shows the live counts in development and "unavailable" in production. Security review: `docs/security-reviews/t0-8.md`.

Open items: nothing calls `installQueues` in deploy yet (T0.14), so a fresh environment has the schema but no queues and the worker refuses to start; the admin jobs page still uses the `?staff=1` fixture and never reads live data in production until a real staff check exists (T0.11/T0.12); retry/backoff/dead-letter numbers and the 5-minute expiry cadence are config defaults, TO VERIFY; pg-boss error events are swallowed until redacted logging exists (T0.13).

## T0.11 step 1: auth API mount (branch t0-11-auth-api, in review)

The T0.5 handlers are mounted at `/api/auth/<action>` (signup, verify-email, login, logout, logout-all, request-password-reset, reset-password). The service is created lazily from the environment. Relative imports in `packages/auth`, `providers`, `core` and `tenancy` now end in `.ts` (mechanical, one commit) because Next could not bundle `.js` specifiers that point at TypeScript files. Security review: `docs/security-reviews/t0-11-auth-api.md`.

Open items: forms still use mocks; client IP header and the shared throttle store (T0.12); real email provider is an owner decision; no session read in the app layout yet.

- docs/specs/search-visibility-spec.md = مرجع SEO/GEO/AEO بعد P0

Search-visibility spec (post-P0): an aggregate reference for the SEO, GEO and AEO modules, uploaded by Othman on 2026-12-04. It does not replace `docs/p0-spec.md`, the ADRs or earlier decisions; on any conflict the older decision wins and the conflict is listed here as a decision needed from Othman. Do not build these modules during P0. Future tables for them start with `sv_`; no P0 table is changed. Limits and weights come from config; only the 7-day trial length is confirmed, the rest are TO VERIFY. No conflicts with accepted ADRs have been recorded yet (not checked line by line). The file is kept verbatim and excluded from Prettier.

## T0.11 step 2: auth pages call /api/auth (branch t0-11-auth-pages, in review)

Signup, login, verify (token), forgot and reset now call `/api/auth/<action>` through `apps/web/lib/auth-client.ts`; the mocks remain only for the `?scenario=` dev preview and are ignored in production. Security review: `docs/security-reviews/t0-11-auth-pages.md`.

Open items: no session read in the app layout yet, so login ends at `/<locale>`; MFA, invite accept and resend-verification are still mocks; no bot-check token on signup (provider TO DECIDE); Arabic copy needs native review.

(Step 3 replaced this line, see the step 3 section.)

## T0.11 step 3: session read in the app layout, logout (branch t0-11-session-layout, in review)

The `(app)` layout reads the session cookie on the server and redirects to login (no session) or verify (unverified email). A Log out button posts to `/api/auth/logout`. Security review: `docs/security-reviews/t0-11-session-layout.md`.

Open items: no workspace membership or role check on `/w/[ws]` routes in the UI yet; `?staff=1` admin fixture still not a real staff check (T0.12); no `returnTo` after login (deliberate, no open redirect); screens now need a signed-in user, so local preview needs `pnpm db:dev` plus a signup (mail files land in `tmp/mail`).

(Step 4 replaced this line, see the step 4 section.)

## T0.11 step 4: onboarding and the /w/[ws] tenant gate (branch t0-11-onboarding, in review)

After login the user goes to `/<locale>/onboarding`: a create-workspace form (server action calling the T0.6 service, user id from the session) that redirects to `/<locale>/w/<slug>/today`. A user who already has a workspace is redirected to it. `/w/[ws]/layout.tsx` is the tenant gate: non-member and missing slug both give 404. Web now depends on `@seo-geo/tenancy`. Security review: `docs/security-reviews/t0-11-onboarding.md`.

Open items: the workspace screens still hard-code `role="owner"` from the mocks (must read the real role before any write action); no rate limit on workspace creation (T0.12); new onboarding Arabic copy needs native review.

(Step 5a replaced this line, see the step 5a section.)

## T0.11 step 5a: real role on the workspace pages (branch t0-11-settings, in review)

The five `/w/[ws]` pages read the signed-in user's real role through `getWorkspaceContext`; the `?role=` query parameter is gone and the hard-coded credits `12` was removed. Security review: `docs/security-reviews/t0-11-roles.md`.

Open items: layout and pages each read the workspace list; `?scenario=` preview still read on these pages; settings and members are still display-only.

(Step 5b replaced this line, see the step 5b section.)

## T0.11 step 5b: real credits balance (branch t0-11-credits-balance, in review)

The credits and today pages show the real ledger balance (`Ledger.balance`, read-only, only after the membership check). A failed read shows no number. Web depends on `@seo-geo/credits` and `@seo-geo/config`; credits imports now use `.ts`. Security review: `docs/security-reviews/t0-11-credits-balance.md`.

Open items: three pg pools in the web process (auth, tenancy, ledger), sizing is T0.12/T0.14; digits default to Latin until the settings page adds the user choice; held credits not shown.

(Step 5c-1 replaced this line, see the step 5c-1 section.)

## T0.11 step 5c-1: migration 0007 for settings (branch t0-11-settings-db, in review)

Adds `users.numbering_system` and five definer functions (preferences get/update, active session list, revoke own session by id, member names). Security review: `docs/security-reviews/t0-11-settings-db.md`. Nothing in the web or services uses them yet.

Open items: no audit rows for profile or session changes (T0.12); the update function does not validate the name length (the service must).

## T0.11 step 5c-2a: settings methods in the auth service (branch t0-11-settings-ui, in review)

`AuthService` and `PgAuthStore` now have `getPreferences`, `updateProfile`, `listSessions`, `revokeSessionById`. The user id always comes from the validated session. 10 new integration tests (auth package: 80 tests). Security review: `docs/security-reviews/t0-11-settings.md`. No route, no UI yet.

Open items: no audit rows or rate limit for these (T0.12); profile locale change does not set the locale cookie yet.

## T0.11 step 5c-2b: settings page (branch t0-11-settings-page, in review)

Settings page now has a real profile form (name, language, digits) and the active sessions list with revoke, via server actions. The digits preference feeds the balance label on today and credits. 6 new catalog keys in ar and en (557 total). Security review: `docs/security-reviews/t0-11-settings-page.md`.

Open items: members list and role changes (next), sign-out-of-all-others, audit rows and rate limits (T0.12), locale cookie not updated on language change, Arabic copy needs native review.

## T0.11 step 5c-3: members page (branch t0-11-members, in review)

`WorkspaceService.listMembersNamed` (names via `workspace_member_names`), a real members page (list for all, role change and remove for admin and owner), server actions that take actor and workspace from the session and slug. 7 new catalog keys (564). Security review: `docs/security-reviews/t0-11-members.md`.

Open items: invites UI (invite accept and resend are mocks), confirm text without the member name, audit and rate limit on actions (T0.12), Arabic copy native review.

## T0.12 part 1: security headers and CSP (branch t0-12-headers, in review)

Middleware adds CSP with a per-request nonce, HSTS (production), nosniff, referrer, permissions, opener and frame headers to every response. The locale layout calls `connection()` so every page renders per request. Checked on a real `next start`: 17 of 17 scripts carry the nonce. Security review: `docs/security-reviews/t0-12-headers.md`.

Open items: style-src still allows unsafe-inline; no CSP report endpoint; browser check belongs to T0.15 E2E.

## T0.12 part 2: shared rate limits, one pool (branch t0-12-ratelimit, in review)

Migration 0008 (`rate_limits` table, `rate_limit_hit` definer function, 28 definer functions, 8 migrations). `PgRateLimiter` in `@seo-geo/auth`. Limits on workspace create, profile save, session revoke, role change and remove (fail closed). Auth, tenancy, credits and the limiter share one pg pool. The restore drill now computes the RLS table count from the source. 3 new catalog keys (567). Security review: `docs/security-reviews/t0-12-ratelimit.md`.

Open items: the login/reset throttle is still in memory (sync interface); no cleanup job for old counters; no limits on invites or email sending yet; limit numbers TO VERIFY; Arabic copy native review.

(Part 3 started below; part 2 merged in #56.)

## T0.12 part 3: audit rows for profile change and session revoke (branch t0-12-audit, in review)

Migration 0009: `auth_update_profile` and `auth_revoke_session_by_id` write a null-workspace `audit_log` row in the same statement; app_owner gets an INSERT-only policy, app_user gets nothing new (28 definer functions, 9 migrations). Tests read the rows back and prove app_user cannot read or forge them. Security review: `docs/security-reviews/t0-12-audit.md`.

Open items: login, logout, password change and reset are not audited yet; no reader for user-level rows; no `ip_hash` on these rows.

(Part 3 merged in #57.)

## T0.13 part 1: log redaction and health endpoints (branch t0-13-observability, in review)

`createLogger` with key and value redaction in `@seo-geo/core`, the web logger, `/api/healthz` (no DB) and `/api/readyz` (503 when the DB is down or slow). No new dependency. Security review: `docs/security-reviews/t0-13-observability.md`.

Open items: Sentry (optional, disabled by default; no account or DSN may be created without asking the user) and an uptime monitor are not built; request ids not wired into the logger; readyz has no rate limit.

(T0.13 part 1 merged in #58.)

## T0.14 part 1: migration lint and dependency audit in CI (branch t0-14-migration-lint, in review)

`scripts/migration-lint.mjs` (immutable migrations, destructive statements need `-- allow-destructive: <reason>`), migration lint in `pnpm lint` (`--all`). The range check, `pnpm audit` and the HTTP end-to-end steps are live in CI since Othman applied them by hand (PR #67, Dec 5 07:52; CI passed on his branch). Security review: `docs/security-reviews/t0-14-ci-gates.md`.

Open items: 1 moderate esbuild advisory via drizzle-kit (dev only); preview and staging deploys and uptime check need an external account (user decision, not built); required-status branch protection is a GitHub setting TO VERIFY.

(T0.14 part 1 merged in #59.)

## T0.15 part 1: docs (branch t0-15-docs, in review)

New: `docs/security/threat-model.md` (STRIDE for the P0 surface), `docs/data-dictionary.md`, runbooks `deploy.md`, `rollback.md`, `restore.md`, `rotate-secrets.md`. Docs only, no code.

Findings written into the docs, none of them fixed yet: (1) `NODE_ENV=production` cannot boot until a production email provider exists; (2) no production migration runner exists (only tests and the drill call `migrate()`); (3) no Dockerfile or host config, hosting TO DECIDE; (4) nothing checks that `DATABASE_URL` logs in as `app_user`; (5) backup schedule, retention and storage TO DECIDE, so no real backup exists; (6) ADR-003 (queue) was never written; ADR-002 is about embedded Postgres, while the spec's suggested ADR-002 (ORM and migrations) is ADR-007.

Open items for T0.15 part 2: browser E2E (sign up, sign in, create workspace, settings, members, language switch, headers in a real browser), a migration runner script, a `DATABASE_URL` role check at boot, ADR-003.

(T0.15 part 1 merged in #60.)

## T0.15 part 2: migration runner and runtime role check (branch t0-15-migrate-cli, in review)

`pnpm --filter @seo-geo/db db:migrate` (reads `MIGRATE_DATABASE_URL` or `DATABASE_URL_DIRECT`, never prints the URL). `/api/readyz` returns 503 in production when the DB login is a superuser, has BYPASSRLS or is in `app_owner`. Tests: 5 for the CLI (real database, exit codes, no secret in output), 8 for the role logic, 1 integration test running the real SQL against `app_user`, `app_owner` and the superuser. Deploy runbook and threat model updated.

Open items: runner never run on a real host; role check runs per readiness call, not at boot; production email provider, Dockerfile and hosting still missing (deploy blockers 1, 3, 5); ADR-003 (queue) still unwritten, ADRs go in their own PR; browser E2E not done.

(T0.15 part 2 merged in #61.)

## T0.15 part 3: ADR-003 (branch t0-15-adr-003, in review)

`docs/adr/ADR-003-queue-pg-boss.md`, status PROPOSED, in its own PR as the rules require. It records the pg-boss decision already in the code. Acceptance needs the owner's yes.

Open items: nothing calls `installQueues` in a deploy (worker cannot start on a fresh environment; written into ADR-003 and deploy.md); pg-boss errors are still swallowed instead of going to the redacting logger; ADR-003 accepted (Dec 4 20:59); ADR-004/005 acceptance and ADR-007 (see Pending approvals); browser E2E: Chrome is at /usr/bin/google-chrome here, but Playwright is not a dependency. Adding it needs the version table and the 14-day check, and a decision on whether to add a dev dependency. Not started.

NEXT TASK (so a bare "continue" works): E2E decision with Main: either add `@playwright/test` as an exact-pinned dev dependency (version table first, 14-day rule) driving the system Chrome, or write the E2E as a Node script with the built-in fetch and `check-locale-html` style server start (no browser). Report the P0 queue as complete except decisions and external items.

## T0.15 part 4: HTTP end-to-end script (branch t0-15-e2e, in review)

`pnpm build && pnpm e2e:http` (scripts/e2e-http.ts, no new dependency). It starts a throwaway PostgreSQL (the CI container when CI_DATABASE_URL is set), migrates it, starts the built app and walks over fetch: health and readiness, /ar and /en direction and CSP nonce, signed-out redirect, CSRF (no Origin, foreign Origin, wrong content type), validation, sign-up, mail file token, unverified redirect, verify (single use), wrong password, sign-in cookie flags, session access, sign-out and the dead cookie. 25 checks.

Open items: it does not cover workspace creation, settings, members or the language switch click (server actions need a browser); a real-browser run is still not done. The CI step is live (PR #67). It runs with NODE_ENV=test because the env schema refuses the file email provider in production.

## T0.12 part 4: auth audit rows (branch t0-12-audit-auth, in review)

Migration 0010 audits login, logout, logout-all and password set or remove in the same statement as the change (docs/security-reviews/t0-12-audit-auth.md). Open items: failed logins, sign-up, verification, reset requests and OAuth linking are not audited; no view reads these rows.

Open item for Othman (not built, a STOP case because it deletes data): the `rate_limits` cleanup job and any retention job for `audit_log`. Needs his decision on how long to keep rows and whether a job may delete them.

## T0.16: flaky test teardown (branch t0-16-test-drop-race, in review)

CI on main at fa06c0e failed once at the credits tests: all 25 passed, then an unhandled 57P01 ("terminating connection due to administrator command") from a pool client still closing when `drop database ... with (force)` ran. Fix: the test helper waits for the database's sessions to end before dropping. Not reproduced locally (3 clean runs each of db, credits, auth, tenancy). Open item: `cluster.stop()` has the same kind of race in principle; not seen in practice.

## T0.17 part 2: release step and container (branch t0-17-deploy-prepare, in review)

Added `packages/jobs/src/install-cli.ts` (`jobs:install`), root `deploy:prepare` (migrate, then install queues), `Dockerfile`, `docker-entrypoint.sh`, `.dockerignore`. Integration test proves: queue schema and tables owned by `app_owner` even from a superuser login, safe to run twice, runtime login can read but not create there, errors never print the URL, host, user or password.

Base image `node:22.23.5-bookworm-slim` pinned by index digest. Node 22.23.5 is dated 2026-11-11 (over 14 days), but the Docker tag was re-pushed 2026-11-24 (11 days ago): an OS-layer rebuild, not a new Node version. TO VERIFY by Othman before first deploy, or wait until 2026-12-08.

UNVERIFIED: `docker build` and the HEALTHCHECK (no Docker here). Checked instead: the entrypoint runs `web` (healthz 200), `release` (refuses without a URL), and an unknown command exits 64. `next start` prints a warning with `output: standalone`; it works, switching to the standalone server is an open item.

## Search-visibility addendum (branch docs/search-visibility-addendum, in review)

Saved verbatim from Othman's WhatsApp message of Dec 5 08:17 as `docs/specs/search-visibility-spec-addendum-coverage-providers.md` (a new file; `search-visibility-spec.md` is untouched). It adds a coverage matrix, provider interface design, free-first build order Z0-Z8 and a TO VERIFY list. Post-P0 reference only: nothing from it is built yet. Both files are in `.prettierignore`.

## T0.17 part 1: SMTP email adapter (branch t0-17-smtp-email, in review)

`SmtpEmailProvider` (no new dependency), `EMAIL_PROVIDER=smtp` with `EMAIL_SMTP_*`, production boots only with it, `pnpm email:test-send`, runbook `docs/runbooks/email-setup.md`, review `docs/security-reviews/t0-17-smtp-email.md`. Deploy blocker 1 is closed in code. Open items: never sent through a real provider (TLS and STARTTLS untested against a real server); no retry or queue; provider, account and DNS are the owner's.

## T0.17 part 4: deploy checklist (branch docs/deploy-checklist, in review)

New `docs/runbooks/deploy-checklist.md`: exact environment variable table (read from `packages/core/src/env.ts` and `.env.example`), one-time database login step, ordered deploy steps, known gaps. Owner-only steps are marked TO DECIDE. Not run on a real host.

## Search-visibility execution plan (branch docs/search-visibility-execution-plan, in review)

New file `docs/specs/search-visibility-execution-plan.md`: one ordered plan merging S0-S8 (first spec) and Z0-Z8 (addendum), three order decisions (free-first SERP timing, B5/C7/C8 in Z3, free A6/A7 in Z7), a table of overlaps with proposed resolutions, and the decisions only Othman can make (Google approvals, legal review, TRG values, retention, spend, marketing wording). Plan only, nothing built. Neither source spec was edited.

## T0.17 part 3: backup and restore scripts (branch t0-17-backup-restore, in review)

`scripts/ops/backup.sh` and `scripts/ops/restore.sh` (new files, never overwrite or delete), guard tests, restore.md updated. UNVERIFIED: round trip needs a pg_dump 18 client (skipped here and in CI; the CI restore drill covers it through the pinned image). Retention, schedule, storage, encryption stay TO DECIDE.

## Z0.1: sv_sites and ownership challenges (branch z0-1-sv-sites, in review)

Migration 0011 adds `sv_sites` and `sv_site_verifications` (workspace_id tenancy, RLS enabled and forced, no DELETE grant, archive only, archived is final). Domain is a bare host checked by regex. One live row per domain per workspace, and one verified owner per domain across all workspaces. Review: docs/security-reviews/z0-1-sv-sites.md.

Open items: nothing checks DNS, a file or a meta tag yet (the check itself is a later Z0 task, no network call is built here). A domain hijack via a stale verified row is not handled: there is no expiry or re-check of verified sites.

## ADR-009 (branch docs/adr-009-owner-decisions, in review)

Records how the owner's open decisions are settled for now (his instruction Dec 5 09:09: order them, decide, execute): plan order confirmed, retention column only, provisional TRG-* defaults that never spend or switch, no marketing claims, no paid provider, Google approvals not submitted, email and hosting left to him with `docs/runbooks/provider-options.md` (read Dec 5, UNVERIFIED rows marked). Z0 starts next.

## Z0.3: provider catalog, plan limits, bindings, usage log (branch z0-3-usage-limits, in review)

Migration 0012: `sv_data_providers` and `sv_plan_limits` (global, read-only for app_user, nothing seeded, no number invented), `sv_provider_bindings` and `sv_provider_usage` (workspace tenancy, RLS forced, no delete). Spend rules in the database: free mode has zero caps, only the workspace owner can make a binding paid or hybrid, a job can only write a free binding, usage is append-only. Quota windows are queries over the usage log (P0 rule: no views). Review: docs/security-reviews/z0-3-providers-usage.md.

Open items: no code yet reads or writes these tables (the registry hooks are still interfaces). The TRG policy table, provider health, switch log and shadow comparison tables are not built. Catalog rows come from the owner role only, there is no staff tool.

## Z0.2: provider abstraction (branch z0-2-provider-abstraction, in review)

`packages/providers/src/search-data/`: shared types (addendum ب-1: provenance with required precision, usage, capabilities), `ProviderError` codes (NO_DATA is not zero), a zod binding config (strict, caps default to zero, free mode cannot have a budget, a legal-flagged link cannot be enabled by config), a registry and `resolve()` (skips disabled, shadow, unknown, wrong-category, incapable, over-quota, circuit-open links; free mode never calls a provider with a cost; paid needs a per-run cap; falls back on error). No real provider, no network, no spend. 13 tests with a fake provider.

Open items: the lint rule that bans product code from importing a provider SDK is not written (no SDK exists yet). Shadow runs are not executed. Quota and usage hooks are interfaces: the tables come in the next Z0 PR. Provider config is read from a typed object, no file loader yet.

## Z0.4: provenance labels and source license register (branch z0-4-provenance, in review)

Migration 0013: `sv_source_licenses` (global, read-only for app_user, nothing seeded, risk defaults to R3 and commercial use to unknown, allowed or R0 needs a reviewer and a date, terms URL must be https) and `sv_data_provenance` (workspace RLS, append-only, precision required, `retention_until` column only: no deletion job, per ADR-009 decision 2). Review: docs/security-reviews/z0-4-provenance.md.

Open items: nothing writes provenance rows yet (the registry hook is an interface). The retention period is Othman's to set before any third-party data is stored. License rows need a human reviewer, none exist. Legal review of R1/R2 sources comes before any adapter that depends on them (ADR-009 decision 6).

## Z0.5: score configs (branch z0-5-score-configs, in review)

Migration 0014: `sv_score_configs`, versioned weights per score. Global, read-only for app_user, nothing seeded, provisional by default. Weights must be an object of non-negative numbers. One active version per score. An active or retired version never changes (a trigger refuses it, also for the owner role): a new version is added instead. Review: docs/security-reviews/z0-5-score-configs.md.

Open items: no scoring code reads these rows yet. No weight or formula is chosen: the numbers are Othman's or a later task's to set, and each stays provisional until confirmed. The formula itself is free text in `formula_note`.

## Z0.6: provisional switch triggers (branch z0-6-provider-policies, in review)

Migration 0015: `sv_provider_policies`, one row per (category, TRG-CLIENTS/MRR/USAGE/QUALITY/RISK). `notify_only` is forced true, so a trigger can only tell the owner, never switch a provider or spend. ADR-009 decision 3 asks for conservative provisional defaults. The "never invent numbers" rule applies, so no threshold is seeded: NULL means not set, and an unset trigger never fires (the most conservative default). A proposed value must say `assistant_proposal` and stay provisional. Only `owner` can be final. Review: docs/security-reviews/z0-6-provider-policies.md.

Decision for Othman: either keep triggers unset until he sends numbers, or approve proposed numbers (to be written by a later PR, labelled assistant_proposal). Open: nothing evaluates triggers yet, and the switch log and shadow tables are not built. This closes Z0 (Z0.1 to Z0.6).

## Z0.7: proposed TRG values (branch z0-7-trg-defaults, in review)

- packages/config/trg.defaults.json holds the five trigger values: TRG-CLIENTS 20, TRG-MRR 500 USD, TRG-USAGE 80 percent for 7 days, TRG-QUALITY 20 percent NO_DATA, TRG-RISK 1 event.
- Every value is labelled assistant_proposal, provisional and notify-only. They are my assumptions, not owner numbers. Main approved them as provisional on 2026-12-05 under the owner's delegation. The owner can change them by a written message.
- trg.ts loads and validates the file. It refuses notifyOnly false, and refuses a final value that is not set by the owner.
- Open: nothing evaluates the triggers yet. The sv_provider_policies thresholds are still NULL, so no migration was edited.

## ADR-010: database and deploy architecture (branch adr-010-database-deploy, in review)

- New ADR-010 (own PR, new file only): PostgreSQL 18 plain SQL, one host-agnostic image, self-hosted container as the portable default, managed Postgres as a later two-variable swap, obstacles table, owner decisions list.
- Vendor facts are read from the pages cited in the ADR on 2026-12-05. Anything not read is marked UNVERIFIED.
- Open: pooler-mode CI test, SMTP TLS test, quota gate and usage recorder (planned, in this order).

## Z0.8: container check in CI (branch z0-8-docker-e2e, in review)

- New `scripts/e2e-docker.ts`, run after the HTTP check by `pnpm e2e:http` (no workflow edit needed, the workflow already runs that command). It builds the image, checks an unknown command exits 64, runs `release` twice on a fresh database on the CI Postgres, checks the Z0 tables exist, starts `web` and `worker`, and checks /api/healthz, /api/readyz (as app_user) and a page. Without docker or CI_DATABASE_URL it skips and exits 0.
- Docs fix: the deploy checklist header no longer says the backup round trip is unverified. CI's restore drill covers it on postgres 18.7. Not run on a real host.
- UNVERIFIED until CI runs it: the docker script has never run (no Docker locally).

## Z1.0: quota gate, usage recorder, provenance writer (branch z1-0-usage-gate, in review)

- `packages/db/src/sv-usage.ts` (`createSvHooks`): deny-by-default gate over bindings and the usage log, recorder for sv_provider_usage, writer for sv_data_provenance. Structural types match the registry Hooks. No migration, no network, no spend.
- 13 Postgres tests as app_user. Security review: docs/security-reviews/z1-0-usage-gate.md.
- Open: not wired into any route or job; gate and recorder are separate transactions (guard rail, not a lock); UTC calendar-month windows; no SDK-import lint rule.

## Z0.9: SMTP TLS and AUTH test (branch z0-9b-smtp-tls, in review)

- New `packages/providers/src/smtp-tls.test.ts`: in-process server, certificates made at test time with openssl in a temp folder (removed after, nothing committed). Covers implicit TLS, STARTTLS, credentials sent only after encryption, refusal of an untrusted certificate (both modes), refusal of a trusted certificate for another host name, STARTTLS not offered, and no credential in the error text.
- No provider code changed. Finding: connecting to an IP address makes Node print a deprecation warning about the TLS server name (RFC 6066). Hosts are names in production, so this affects tests on loopback only.
- The first branch (z0-9-smtp-tls, PR 87) failed the history secret scan on the fake test password. Pushed commits are not rewritten, so the same test moved to this new branch with the fixture marker. PR 87 is closed unmerged, its branch is kept.
- UNVERIFIED: a real provider's TLS (needs the owner's email account), certificate chains from public authorities.

## Z1.2: site ownership check (branch z1-2-site-ownership, in review)

- `packages/core/src/site-verification.ts`: token, challenge text, verifier for DNS TXT, file and meta tag with injected lookups (fakes in tests, no network). Same-site redirect rule, exact-match rule, head-only meta rule.
- `packages/db/src/sv-verification.ts`: start and record, inside the tenant transaction. Migration 0016: only job/owner/admin may update a verification row, and a site domain cannot be an IP address.
- Security review: docs/security-reviews/z1-2-site-ownership.md.
- Open: no live lookup wired; verified-site expiry undecided (never expire, re-check every N days, or re-check on a signal); challenge TTL has no default; nothing calls the verifier yet.

## Z1.1: pooler-mode check in CI (branch z1-1-pooler-test, in review)

- New `scripts/e2e-pooler.ts`, run after the container check by `pnpm e2e:http` (no workflow edit). PgBouncer in transaction mode with ONE server connection sits between app_user and the CI Postgres. 40 concurrent clients, half per workspace, each see only their own workspace; clients with no context see zero rows; the pooler used at most one server connection. This closes the "pooler test planned" row of ADR-010 (ADR not edited, it has its own PR rule).
- The image is third-party (edoburu/pgbouncer v1.26.1-p0, pushed 2026-10-19), pinned by index digest. Publisher trust is UNVERIFIED. It is used in CI only.
- UNVERIFIED until CI runs it: the script never ran (no Docker locally). A real managed pooler (host's own) is not covered.

## Z1.3: provider SDK import rule (branch z1-3-sdk-import-rule, in review)

- `packages/providers/src/sdk-import-rule.ts` and a test that runs under `pnpm test` (no workflow edit): no source file outside packages/providers/src imports a denied provider SDK package (openai, @anthropic-ai/sdk, googleapis, @aws-sdk/*, and others in the list), and no other package.json lists one. Scanner covers import, side-effect import, dynamic import and require.
- Sentry is deliberately not on the list: it stays an optional, disabled-by-default dependency (older rule), decided when an account exists.
- Open: the list is names only and grows when a provider is chosen; it is a test, not an ESLint rule, so editors do not underline a violation (CI does).

## Pending approvals

ADR-004, ADR-005 and ADR-007 are accepted (ADR-004 and ADR-005 on Dec 3 by the docs PR, ADR-007 on Dec 5 08:06). Password minimum 12 is still TO VERIFY.

## Next step

After T0.I1 is green, T0.I2 the language switcher. Credits stay display-only. Arabic catalog copy still needs native-speaker review.

After T0.I2 is green, the next unblocked UI is the trial landing or the dashboard shell, both against mocks. Credits stay display-only. Arabic catalog copy still needs native-speaker review.

After the free-trial page is green, the next unblocked screen is the dashboard shell against mocks. Credits stay display-only. Arabic catalog copy still needs native-speaker review.

After T1.D1 is green, the next unblocked screen can be the Super-Admin shell against the staff fixture. Do not add an audit_log table. Credits stay display-only. Arabic catalog copy still needs native-speaker review.

Do not add an audit_log table or a staff SSO flow. Credits stay display-only. Arabic catalog copy still needs native-speaker review. The admin subdomain and the 12-hour staff session are still TO DECIDE.

Credits stay display-only. Arabic catalog copy still needs native-speaker review. The plans destination and the one-prompt-per-session upgrade rule are only partly covered: the banner can be dismissed for the session, and there is no plans page yet.

## Open items (T1.T5 trial banner)

- TO DO: wire the trial banner to real trial data. `apps/web/lib/trial-state.ts` `getTrialState()` returns null, so the banner is hidden for every user. The hard-coded demo values (7 days, 12 credits) were removed from the layout. Task number: T0.11 (dashboard with credits balance) is the first task that can supply real data, and it needs T0.6 (workspaces) and T0.7 (ledger). This assignment is my inference. TO CONFIRM by Othman.
- OPEN: the web tests log `IntlError: FORMATTING_ERROR` for two strings called without their variables: `trial.banner.daysLeft` ("days") before `fillTrialDays`, and the command palette empty label ("query"). Tests pass. Not fixed here, separate PR.

Credits stay display-only. Arabic catalog copy still needs native-speaker review.

Do not start a trial record in this task. Credits stay display-only. Arabic catalog copy still needs native-speaker review.

Credits stay display-only. Arabic catalog copy still needs native-speaker review. The home page does not invent statistics.

Do not derive a credit balance from these limits. Credits stay display-only. Arabic catalog copy still needs native-speaker review. Limits other than the 7-day length are still proposed.

Do not invent trial insights or credit balances in email. Arabic catalog copy still needs native-speaker review.

Do not send these events to a vendor from this task. Credits stay display-only. Arabic catalog copy still needs native-speaker review.

## Z1.4 notify-only TRG evaluator (PR open)

- Migration 0017 `sv_trg_notices` (RLS, job-only insert, owner/admin may acknowledge, no delete). `sv-trg.ts`: pure `evaluateTriggers`, `usageAgainstLimit`, readers and `recordNotices`. Review: docs/security-reviews/z1-4-trg-notices.md.
- Open: no caller or scheduler runs it; no delivery channel for notices (owner decision); only TRG-USAGE has data; sustained-days values come from config, none set.
- Next: Z1.5 CSV import path (no OAuth), then Z2 audit/crawler foundations.

## Z1.5 CSV import for client data (PR open)

- `packages/core/src/csv-import.ts` (export `./csv-import`): RFC 4180 parser with hard limits (bytes, rows, columns, cell length, NUL refused), header mapping (English or Arabic names), per-row errors by line, formula-character neutralising, domain and email column parsers. Pure: no network, no database, no OAuth. Limits are engineering limits for hostile input, not product numbers.
- Open: no upload endpoint, no storage of imported rows, no column spec for real client tables yet (needs the Z1 client data model). Other encodings (UTF-16, Windows-1256) are not detected: only UTF-8 text. `;` delimiters (common in Arabic-locale Excel) are not supported yet. Arabic header names need native review.
- Next: Z2 audit/crawler foundations (CWV budgets from the standards doc).

## Z2.0 CWV budgets (PR open)

- `packages/core/src/cwv-budgets.ts` (export `./cwv-budgets`): LCP 2500 ms, INP 200 ms, CLS 0.1 as config with the source URL, and a pure `checkCwv` (lab vs field labelled; field only comparable at p75). CLS value now VERIFIED from https://web.dev/articles/vitals (read 2026-12-05); the standards doc line updated (docs-only edit, not an ADR).
- Open: nothing measures anything (no crawler, no Lighthouse run, no field data); lab runs need a host or CI job decision. Budgets are Google's thresholds, not a promise to users: no marketing claim.
- Next: Z2.1 crawl planning (robots.txt parser and URL frontier, pure, SSRF via safeFetch only).

## Z2.1 crawl planning (PR open)

- `packages/core/src/crawl-plan.ts` (export `./crawl-plan`): robots.txt per RFC 9309 (source https://www.rfc-editor.org/rfc/rfc9309.html, read 2026-12-05: product-token groups, longest match, allow wins ties, `*` and `$`, 500 KiB limit, 4xx allow all, 5xx/network disallow all) and a same-origin URL frontier with page and depth caps and skip reasons. Pure, no network.
- Open: no fetcher wired (must use safeFetch, which already blocks private addresses); robots cache (24 h max per RFC) not built; redirect-following for robots.txt (max 5) is the fetcher's job; crawl-delay and sitemap parsing not built; page and depth caps are caller arguments with no default (plan limits come from config, none invented); product token name not chosen (owner/brand decision).
- Next: Z2.2 HTML audit checks (title, meta description, canonical, headings, hreflang) as pure functions over parsed HTML, with a bounded parser.

## Z2.2 HTML on-page audit (PR open)

- `packages/core/src/html-audit.ts` (export `./html-audit`): bounded tokenizer (2 MB, 50k tags; skips comments, script, style, template) and `auditHtml(html, pageUrl)` returning facts plus findings: title, meta description, canonical (missing, multiple, invalid, other origin), h1, heading skips, noindex, html lang, viewport, hreflang (shape, duplicates, self link, x-default). Facts only: no scoring, no length thresholds (no number invented).
- Open: not a full HTML5 parser (no implied tags, no `<base>`, no X-Robots-Tag header, no JS-rendered content); hreflang check is shape only (RFC 5646 subset), return-link reciprocity needs several pages; length guidance for titles and descriptions needs a verified source before any threshold; Arabic message text for findings needs native review; nothing feeds this from a crawl yet.
- Next: Z2.3 audit result model (tables or JSON contract for findings per page, tenant-scoped, archive-only).

## Z2.3 audit result model (PR open)

- Migration 0018: `sv_audit_runs` (verified site only, queued to running to completed/failed/canceled, forward only) and `sv_audit_findings` (job-only insert, open runs only, codes and short facts, no page copies). RLS, no delete. Review: docs/security-reviews/z2-3-audit-results.md.
- Open: no job creates runs or writes findings; no crawler wired; no retention rule for old runs (owner decision, ADR-009 says retention column only, none added here); findings detail must be escaped by the UI; per-plan run quotas not enforced.
- Next: Z2.4 audit runner that glues crawl-plan, html-audit and cwv-budgets over an injected fetcher and writes findings through a DB interface (tested with fakes and Postgres, no live crawl).

## Z2.4 audit runner (PR open)

- `packages/core/src/audit-runner.ts` (export `./audit-runner`): `runAudit` wires robots.txt, the frontier, `auditHtml` and a sink over an INJECTED page fetcher. `safeFetchPage` is the production fetcher (wraps `safeFetch`: private addresses, bad ports, credentials, oversize bodies refused; fixed user agent passed in; byte and time caps passed in). `packages/db/src/sv-audit-sink.ts` writes run state and findings as the job.
- Tests: local fixture HTTP server on 127.0.0.1 with an injected test fetcher (robots, caps, loops, redirects, non-HTML, 404, cancel, robots 5xx, sink failure); proof that the production fetcher REFUSES that loopback server; Postgres tests for the sink (chunking, 200 char detail cut, finished run refuses findings, user cannot write). No real site is contacted anywhere.
- Open (owner items for a REAL crawl): a host to run it; the crawler product token / user-agent name (brand decision; test files use a placeholder, nothing ships a default); a job that creates runs for verified sites only and calls `runAudit` (none yet); when to switch it on. Engineering open items: no robots cache, no crawl-delay, no sitemap, no per-host politeness delay (needs a number from a verified source or owner), no concurrency (serial), core runner and db sink are matched by shape and not by a shared type, no CWV measurement (needs a browser/lab host).
- Next: Z2.5 audit job entry point (creates nothing without a verified site, runs one queued run through `runAudit` with the db sink; disabled by default behind a feature flag; tested on Postgres with the fixture server).

## Z2.5 audit job entry point (PR open)

- `packages/core/src/audit-job.ts` (export `./audit-job`): `runAuditJob` runs ONE queued run. `AUDIT_CRAWL_ENABLED = false` ships off; a disabled job claims nothing and fetches nothing. It validates settings first (crawler token shape, page and depth within engineering ceilings 1000 and 10, which are safety ceilings and not plan limits), refuses a run whose site is no longer verified or whose stored domain is not a plain host (closes the run as failed with a fixed code, no fetch), and crawls only `https://<domain>`. `loadNextQueuedRun` (db) reads the oldest queued run with the site status as of now.
- Open: nothing schedules the job and nothing creates queued runs (no endpoint, no UI, no pg-boss queue; adding a queue touches packages/jobs and needs the go-live decision); `@seo-geo/jobs` has no dependency on core (a new workspace edge changes the lockfile, left for the wiring PR); the switch is a constant, not an env flag (a deliberate code change plus review to turn on).
- Owner items before any real crawl: host, crawler name, go-live decision, per-plan run and page limits.
- Next: Z2.6 report model from findings (group by code and severity labels as config, no scoring numbers), pure.

## Z2.6 audit report model (PR open)

- `packages/core/src/audit-report.ts` (export `./audit-report`): `buildAuditReport(findings, { sampleSize })` groups findings by code, counts distinct pages, keeps sorted sample URLs, and adds severity and category from `FINDING_META`. No score, no invented number. Severity labels are an assistant proposal (provisional, `severityProvisional` is always true) for the owner to confirm. User text is looked up by key `audit.finding.<code>` (not yet added to i18n).
- Open: i18n strings (English and Arabic, Arabic needs native review) for each key; owner to confirm severity labels; no UI, no endpoint, no PDF/export; no trend between runs.
- Next: Z2.7 i18n keys for finding codes (English text, Arabic marked needs-review) plus a test that every code in FINDING_META has a key in both locales.

## Z2.7 audit finding texts (PR open)

- New catalog file `audit.json` in all ten locales: 31 keys (`audit.finding.<code>` for each code, shared texts for HTTP status, fetch failure and unknown codes, and `audit.severity.<level>`). English and Arabic hold text; the other locales hold null and fall back (same as the existing files). `messageKeyFor` in audit-report picks the key. i18n key count test: 567 to 598. A core test checks every code has text in English and Arabic.
- Open: the Arabic text is a seed and NEEDS native review (ARABIC_NEEDS_NATIVE_REVIEW stays true); the English wording is plain and has not had a brand/voice review; no UI shows these yet.
- Next: Z2.8 STATE.md/plan roll-up: write the Z-series status and the owner-decision list into one file (docs/z-series-status.md) so Othman can read what is built, what is off, and what waits for him.

## Z3.0 audit queue wired behind the flag (PR open)

- New queue `search.audit-run` (no automatic retry, expiry 1800 s TO VERIFY with real run times) in `packages/jobs`. `registerWorkers` subscribes it only when the injected audit service says `enabled`; a malformed payload fails the job. `apps/worker/src/audit-wiring.ts` builds the service: each database call is its own short transaction with the workspace set and no user (job role); the run is claimed with `loadQueuedRun` (only that run, only while queued). `@seo-geo/db` moved to a runtime dependency of the worker (lockfile edited to match; CI install is the check).
- Ships OFF: the worker default passes `AUDIT_CRAWL_ENABLED` (false), empty token, so no subscription exists and queued jobs wait. Tests inject a fake fetcher and the placeholder token `TestOnlyPlaceholderBot`.
- Open: nothing creates queued runs or sends jobs yet (no endpoint, no UI); no env switch (still a code constant); real crawl needs host, crawler name, go-live decision, per-plan limits (owner items unchanged).
- Next: Z3.1 sites screens (add site, ownership check, audit results) from docs/design/ui-ux-p1-product-screens.md, with the endpoint layer they need.

## Z3.1 sites service (PR open)

- `packages/db/src/sv-sites.ts`: tenant-scoped reads and writes for sv_sites (list, get, create, archive, latestVerification). Nothing new is granted: RLS policies decide (read any member, write owner/admin or the job; a member's archive silently changes no rows). A live duplicate domain maps the 23505 to DomainTakenError; an archived domain can be added again; archived stays archived. No DELETE anywhere.
- Integration tests (6): member reads, member cannot write, duplicate-then-archive-then-re-add, bad domains refused by the check constraint, latest verification, archived listed last.
- Open: no web screens yet (Z3.2); no rename; verification TTL stays an open product decision (the check needs a number, tests use 72 h).
- Next: Z3.2 web screens (sites list with real data, add-site, verification flow) from docs/design/ui-ux-p1-product-screens.md plus server actions and i18n keys.

## Z3.2 sites screens (PR open)

- Sites list now reads real data (`apps/web/app/[locale]/(app)/w/[ws]/sites/page.tsx`): add-site form for owner/admin, empty state, error state, status label per site. The old mock rows and `?scenario=` switch are gone from this page. Site page (`sites/[siteId]`): status, ownership challenge (DNS TXT, file or meta tag, from `describeChallenge`), start a new check, "Check now", result and failure reason by fixed message key, archive with a note that it is final.
- Server actions take actor and workspace from the session and URL slug; rate limits `site.change` and `site.check` (provisional). `apps/web/lib/sites-service.ts` goes through `withMember`; the check does two short transactions around the network call. `@seo-geo/db` added to the web app dependencies (lockfile edited by hand, CI install validates).
- i18n: 40 new keys under `sites.*` (English and Arabic text, other locales null). Key count test 598 to 638. The Arabic text is a seed and NEEDS native review.
- Security review: `docs/security-reviews/z3-2-sites-screens.md`.
- Open: no audit start button and no audit results page (Z3.3: needs an endpoint that creates a queued run, which also needs the crawl flag and owner items); no rename; no loading skeleton file (pages render server side); the Next.js build of the new routes is only checked by CI; no browser check (owner item); verification TTL still 72 h placeholder.
- Next: Z3.3 audit results page from `buildAuditReport` (read-only, five states, no start button until the flag is on).

## Z3.3 audit results page (PR open)

- Read-only page `sites/[siteId]/audit` with all five states in words: empty (verified or pending site), queued and running (no percentage), failed (reason by fixed key), canceled, completed (pages checked, pages with findings, total, finish time; groups by severity with sample URLs; "no problems found"; a partial note when the run has more than 5000 findings; a provisional-severity note). Link from the site page. No start button.
- Data: `packages/db/src/sv-audit-read.ts` (`latestRun`, `runFindings`, exported through `@seo-geo/db/sites` for the web app) and `getSiteAudit` in the web service. 24 new i18n keys (`audit.page.*`).
- Fixed a latent bug from Z2.7: `audit.json` used flat dotted keys, which next-intl cannot resolve, so `audit.finding.*` and `audit.severity.*` would have shown as missing at runtime. The files are now nested objects (same flattened paths, same key count logic); a new test checks that every key the audit screens use resolves to real text in English and Arabic. Key count 638 to 662.
- Security review: `docs/security-reviews/z3-3-audit-results.md`.
- Open: no way to create a queued run (needs the start endpoint, the crawl switch and the owner items); severity labels provisional; Arabic seed needs native review; no browser check; no trend between runs.
- Next: Z3 per `docs/specs/search-visibility-execution-plan.md` (AEO plus B5/C7/C8, crawler-only items; read the plan first).

## Z3.4 structured data checks (PR open)

- New pure module `packages/core/src/structured-data.ts` (C2 first slice, B5 entity signals): reads `<script type="application/ld+json">` blocks and returns facts as findings: `jsonld_invalid`, `jsonld_no_type`, `jsonld_missing_property` (detail `Type.prop`), `jsonld_faq_not_visible`, `jsonld_org_no_id`, `jsonld_org_no_sameas`. Wired into `auditHtml`; pages with no JSON-LD produce no new findings.
- Bounds: 50 blocks, 200,000 chars per block, 500 nodes. No network, no eval, JSON.parse only.
- `RULES` is a data table (Article, NewsArticle, BlogPosting, Organization, BreadcrumbList, FAQPage, Question, Answer) set by the assistant and NOT checked against current schema.org or Google documentation (TO VERIFY). Nothing claims a rich result.
- i18n: 6 new `audit.finding.*` keys (English and Arabic seed, other locales null). Key count 662 to 668. Severity labels provisional.
- Open: Microdata and RDFa not read; no HowTo, QAPage, Speakable or schema generation; C1 answer-length range, B5 robots/AI crawler list and llms.txt, C7 and C8 still to do; rule table needs verification.
- Next: Z3.5 B5 robots.txt AI-crawler access report (crawler list as config, TO VERIFY) and the no-JavaScript readability check, then C1.

## Z3.5 GEO readiness: AI crawler access and no-JS check (PR open)

- New pure module `packages/core/src/geo-readiness.ts` (B5, crawler-only, no LLM call). `blockedAiCrawlers` reads robots.txt and lists the AI crawler tokens that a group names and blocks from the home page. The audit runner emits `ai_crawler_blocked` (info level, detail is the token) and keeps crawling. Tokens blocked only through `*` are not repeated (the normal crawl check reports them).
- `nojs_no_content` (in `auditHtml`): the first HTML has no visible words but loads a script. It says content may need JavaScript, not that the page is broken.
- `AI_CRAWLERS` is a data table (GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, PerplexityBot, Google-Extended, Applebot-Extended, CCBot) set by the assistant and NOT checked against each provider's current docs (TO VERIFY). No text says that opening access increases mentions in AI answers; blocking may be a deliberate rights decision.
- i18n: 2 new `audit.finding.*` keys (en + ar seed, others null). Count 668 to 670. Severity labels provisional.
- Open: no llms.txt check (usefulness TO VERIFY, needs a fetch step), no WAF/CDN user-agent test (needs real requests), no chunkability score, no per-bot "allowed" display on the results page.
- Next: Z3.6 C1 on-page AEO checks (question headings, list/table presence, first answer paragraph length reported as a number with no verdict until a range is decided).

## Z3.6 on-page AEO facts (PR open)

- New pure module `packages/core/src/aeo-onpage.ts` (C1 first slice, no network, no LLM). Finds h2/h3 question headings (English and Arabic question words or a question mark) and reads what follows each: paragraph, list, table or nothing before the next heading. `extractAeoFacts` also returns the word count of the first answer paragraph as a NUMBER. There is no ideal range and no score: the range is an open product decision (needs real snippet data, TO VERIFY).
- Findings in `auditHtml`: `aeo_no_question_headings` (info, only when the page has h2/h3 headings) and `aeo_question_no_answer` (low). Existing fixture in html-audit.test.ts got a question heading so "complete page" still has no findings.
- i18n: 2 new `audit.finding.*` keys (en + ar seed, others null). Count 670 to 672. Arabic question patterns need native review (dialects differ).
- Open: no answer-length verdict, no definition-first check, no H2/H3 question ratio shown, no rendered-DOM variant, severity provisional.
- Next: Z3.7 C8 E-E-A-T supporting signals (author byline, dates in page vs schema, About/Contact/policy links, HTTPS), reported as facts, no "E-E-A-T score".

## Z3.7 forward obstacle review (PR open, docs only)

- `docs/reviews/forward-obstacles.md`: what is hard to change later (schema, constants, locales, provider coupling, tooling), with owner questions. No code changed: every item is one constant, one table or an owner decision.
- Owner questions: retention/erasure for sv_ data, agency model for domains, first locales, crawl go-live as code change or env switch.
- Next: Z3.8 C8 E-E-A-T supporting signals as facts (author byline, dates page vs schema, About/Contact/policy links), no "E-E-A-T score".

## Z3.8 E-E-A-T supporting signals (PR open)

- New pure module `packages/core/src/eeat-signals.ts` (C8 first slice, no network, no LLM). Facts only, NOT a score and no claim that Google ranks by it. Wired into `auditHtml`: `eeat_not_https` (from the URL), on article pages (Article/NewsArticle/BlogPosting JSON-LD or og:type article) `eeat_no_author`, `eeat_no_date`, `eeat_date_mismatch` (JSON-LD datePublished vs meta/`<time>` by day), and on the home page only `eeat_no_about_link`, `eeat_no_contact_link`, `eeat_no_policy_link`.
- `structured-data.ts` now also exports `jsonLdNodes` and `nodeTypes`.
- The runner fixture site is plain http, so a clean page there now reports `eeat_not_https`; the audit-runner test says so.
- i18n: 7 new `audit.finding.*` keys (en + ar seed, others null). Count 672 to 679. Link-word lists and Arabic text need native review. Severity provisional (info/low).
- Open: no author page or credentials check, no sources/citations check, no YMYL flag, no site-level (crawl-wide) aggregation of About/Contact links beyond the home page, no review/award checks.
- Next: Z3.9 C7 voice-readiness facts from existing signals (Speakable present, NAP/opening hours in JSON-LD, mobile viewport), labelled "readiness" only, no assistant-specific claims.

## Z3.9 voice readiness facts (PR open)

- New pure module `packages/core/src/voice-readiness.ts` (C7 first slice, no network, no LLM). The word is readiness: nothing measures voice search or says an assistant uses these signals. `voice_no_speakable` (info, article pages only; Speakable support varies, TO VERIFY) and `voice_local_missing_property` (low; detail telephone, address or openingHours) for a local business node. Viewport is already `viewport_missing` and is not repeated.
- The local business type list is a short provisional list; unlisted subtypes are not read.
- i18n: 2 new `audit.finding.*` keys (en + ar seed, others null). Count 679 to 681. Arabic needs native review.
- Open: no conversational-phrasing or pronounceability check, no per-assistant claims (TO VERIFY each), no speed check (needs real measurement, A2).
- Z3 crawler-only items (C1, C2, B5, C7, C8 first slices) are now all in. Next: wire the results page to group findings by area (SEO, GEO, AEO, voice, trust) as labels only, no score (D1 score stays an owner decision), then re-read docs/z-series-status.md and update it.

## Z3.10 area labels on audit results (PR open)

- `areaFor(code)` and `AREAS` in `packages/core/src/audit-report.ts`: each finding code maps to seo, geo, aeo, voice or trust (default seo). Each report group carries `area`. The results page lists findings under an area heading; severity order inside each area is unchanged. Labels only, no score per area (D1 is an owner decision).
- i18n: 5 new `audit.area.*` keys (en + ar seed, others null). Count 681 to 686. The core i18n coverage test now includes them.
- `docs/z-series-status.md` refreshed (built list, gaps, owner decisions 10 to 15).
- Open: area mapping is an assistant proposal (e.g. JSON-LD is shown under AEO, nojs under GEO); no area summary counts; no per-area filter.
- Next: nothing crawler-only is left that needs no account or host except polish. Candidates: llms.txt check as an optional fetch (usefulness TO VERIFY), chunkability facts (B5.4), definition-first check (C1.5). Pick chunkability facts next unless Main redirects.

## Z3.11 chunkability facts (PR open)

- New pure module `packages/core/src/chunk-facts.ts` (B5.4, no network, no LLM). `extractChunkFacts` splits a page at h2/h3 and reports, per section, the word count and whether it holds a list or table. Numbers are reported only: no good length, no score (range is an open decision, TO VERIFY with real data).
- One finding, `chunk_no_subheadings` (info, area GEO): the page has paragraphs and no h2/h3 at all. It needs no number.
- i18n: 1 new `audit.finding.*` key (en + ar seed, others null). Count 686 to 687.
- Open: the section facts are not shown on the results page (no per-page view yet), no definition-first check (C1.5), no last-updated check, no llms.txt check (needs a fetch step, usefulness TO VERIFY).
- Crawler-only work that needs no account, host or owner decision is now exhausted apart from those polish items. Next: report to Main and wait for direction, or take the owner-decision-free polish above.

## Z3.12 definition-first and last-updated checks (PR open)

- C1.5 `aeo_definition_not_first` (info, AEO): a "what is" question (English or Arabic) whose first answer sentence has no definition marker (is, means, refers to, هو, هي, يعني, عبارة عن). Reads the first sentence only. The word lists are provisional and the Arabic needs native review. `extractAeoFacts` now also returns the start of the first answer paragraph.
- `eeat_no_modified_date` (info, trust): article page with no dateModified in JSON-LD, no article:modified_time and no og:updated_time.
- i18n: 2 new `audit.finding.*` keys (en + ar seed, others null). Key count 687 to 689.
- Open: the definition check ignores question forms outside the list; no check that the modified date is not before the published date; section facts still not shown on the results page (not stored: showing them needs a new table, a migration and a decision on what to list, so it is its own task).

## Review pack for the owner (docs only, Dec 5)

- `docs/reviews/arabic-review.csv` (740 rows: 689 catalog, 47 email, 4 in code) and `docs/reviews/arabic-review.md` (how to fill it, plus the Arabic word lists copied from `aeo-onpage.ts` and `eeat-signals.ts`). Native review is still pending; `ARABIC_NEEDS_NATIVE_REVIEW` stays true. 423 catalog rows are not used by any screen yet.
- `docs/reviews/run-locally.md` (plain steps) and `docs/reviews/screenshots/` (19 headless Chrome screenshots, Arabic and English, from a build on a throwaway local database). Taken by a script: not a substitute for the owner's real-browser check. The audit results page was not captured (crawl off, no data).
- Open: `app/[locale]/layout.tsx` passes the language-suggestion templates (`i18n.suggest.title`, `i18n.suggest.dismiss`) through `translate` without their `{language}` and `{current}` values. The dev server logs a FORMATTING_ERROR on every page. The pages still render. Needs a raw-template helper.
- Open: no terms or privacy page, no billing, no robots.txt or sitemap, `/login/mfa` is a preview mock, no real email sender, no monitoring wired (see the report to the owner of Dec 5).

## Suggest-template fix, robots.txt, sitemap, icon (Dec 5)

- `translateRaw` in `@seo-geo/i18n` returns a message with its `{placeholders}` untouched. The locale layout uses it for the language-suggestion templates, which the client fills in. The FORMATTING_ERROR in the dev log is gone and the page text is unchanged.
- `/robots.txt`: allows `/ar`, `/en` and the free-trial pages; disallows `/api/`, `/w/`, `/admin` and `/onboarding` in both languages; points at the sitemap. It names no crawler and does not touch the audit crawl (still OFF).
- `/sitemap.xml`: four public URLs (landing and free-trial, ar and en) with hreflang alternates. Built from `APP_URL` at request time. Nothing behind sign-in is listed.
- `/icon.svg`: a plain placeholder mark, not a brand decision.
- Middleware matcher now skips `icon.svg`, `robots.txt` and `sitemap.xml` so they are not redirected to a locale.
- Open: robots disallow is advice, not access control. The owner's crawler token and the real domain are not set. Per-page metadata (titles, descriptions, canonical, Open Graph) is not checked or added here.

## Full project inventory (Dec 5)

- `docs/reviews/full-project-inventory.md`: packages and sizes, routes, migrations and tables, jobs, all 46 finding codes, i18n counts, docs and ADRs, CI, PRs #70 to #120 by theme, built vs stubbed vs missing, owner decisions with recommendations, gap list. Counts were made by script on main `ec9a90d`; unchecked items are marked UNVERIFIED in the file.
- Open (new, high): admin pages are gated only by `?staff=1` (`apps/web/lib/admin-shell.ts`, a fixture). A signed-in user who adds the parameter can open `/admin/jobs` and see queue counts. Needs a real staff role check, negative test and a security review file. Listed as G1 in the inventory.

## G1 staff gate (PR open)

- Migration 0019: `staff_members` (RLS forced, no access for `app_user`) and `auth_is_staff(uuid)`. The `?staff=1` fixture is gone: all six `/admin/*` pages call `currentUserIsStaff()` (`apps/web/lib/staff.ts`) and return 404 unless the signed-in, verified user is listed. Staff is added by hand: `docs/runbooks/staff-access.md`. Security review: `docs/security-reviews/g1-staff-gate.md`.
- Open: no audit row for staff changes; no second factor or short session for staff; no staff roles; `/admin/jobs` stays unavailable in production until the queue-read rights are checked. Next free migration: 0020. The earlier note that admin was gated by `?staff=1` is now resolved.

## G2: auth audit rows (migration 0020)

Sign-up, verification request and first verification, reset request, OAuth link, failed login (one per user per minute, existing accounts only) and staff changes are audited. See `docs/security-reviews/g2-auth-audit-rows.md`.

Open items: no cleanup job for audit rows (ADR-011 sets 90 days, deferred); no off-host log shipping; the staff trigger records a database login, not a person.

## 2026-12-06: baseline and planning docs (BL-02)

- Head at this point: `ea0e175`. The earlier header line "Next: T0.4" at the top of this file is stale and kept for history (additions only): the work reached G2 (audit rows, migration 0020) and the next free migration number is 0021.
- Baseline of checks at one commit: `docs/reviews/baseline-2026-12-06-ea0e175.md` (975 tests pass; e2e-docker and e2e-pooler left to CI).
- Planning docs: the corrected v2 set and the unified backlog were added in PR #124 (new files only; the original versions are not in the repo and stay with the owner).
- Not in code yet (checked on `3148d75`): run creation and the audit queue producer. The consumer side exists; `AUDIT_CRAWL_ENABLED` is `false`.

## 2026-12-06: P1-02A redirect policy

`safeFetch` has a `redirect` option (follow, stop, predicate). `safeFetchPage` refuses cross-host redirects before any request. Review: docs/security-reviews/p1-02a.md. Crawl flag still false. Next: P1-02B (pacing, Retry-After), P1-02C (allowed host, sitemap).

## 2026-12-06: repo hygiene (BL-07)

- The worker now logs pg-boss `error` events through the redacting logger instead of ignoring them (`apps/worker/src/boss-errors.ts`, 3 unit tests). `installQueues` (install CLI) still ignores the event: open item.
- New dated files: `docs/data-dictionary-2026-12-06.md` (adds sv_trg_notices, sv_audit_runs, sv_audit_findings, staff_members and the audit action list), `docs/security/threat-model-2026-12-06.md`, `docs/build/merge-security-checklist.md` (owner decision C15, 7 points). The older data dictionary and threat model are unchanged.
- Next free migration number: 0021.

## 2026-12-06: P1-02B pacing and limits

Runner options for min delay, run time limit and 429/503 retries, all optional with no default numbers (owner decision, config in P1-01D). New finding and failure codes `crawl_rate_limited`, `crawl_time_limit`, `rate_limited`, `time_limit` with ar and en text (Arabic needs native review). Crawl-delay not implemented. Review: docs/security-reviews/p1-02b.md.

## 2026-12-06: P1-02C primary host and sitemap

Shared `allowed-host.ts` (rule unchanged, moved), runner `domain` and `sitemap` options (off when absent, caps have no defaults), internal sitemap parser, four new findings in ar and en (Arabic needs native review). Review: docs/security-reviews/p1-02c.md. Step 8 (crawler safety) is complete with this PR.

## 2026-12-06: P1-01A run creation

Migration 0021 (`idempotency_key`, one active run per site), `createAuditRun` in packages/db, `startAudit` service with rate rule `auditStart` (10 per hour, TO VERIFY). No job and no crawl yet (P1-01B). Four existing integration tests adjusted to the one-active-run rule. Review: docs/security-reviews/p1-01a.md. Next migration number: 0022.

## 2026-12-06: P1-01B job dispatch

Migration 0022 (id-only definer function listing queued runs), `enqueueAuditRun`, a dormant dispatch job in packages/jobs (scheduled only with a dispatch config, cron is an owner decision), `exclusive` policy on the audit queue for deduplication. The web app has no job client by design. Open: worker not wired to pass a dispatch config, existing-queue policy change TO VERIFY. Review: docs/security-reviews/p1-01b.md. Next migration number: 0023.

## 2026-12-06: P1-01C reaper and cancel

Migration 0023: `cancel_requested_at`, `sv_audit_run_cancel` (owner or admin, queued cancels at once, running gets a flag) and `sv_audit_runs_reap_stale` (job only, `failed / timed_out`). Runner stop signal may be async and is database backed. Dormant reaper job (`search.audit-reaper`, scheduled only with a config; cron, margin and limit are owner decisions). `cancelAudit` web service, no UI. New audit actions: `audit.run_canceled`, `audit.run_cancel_requested`, `audit.run_timed_out` (the dated data dictionary is not changed). Open: UI, copy for `timed_out`, worker not wired to pass reaper config, cancel rate limit TO VERIFY. Review: docs/security-reviews/p1-01c.md. Next migration number: 0024.

## 2026-12-06: P1-01D crawler settings

`readCrawlerConfig` (packages/core), required settings when the crawl flag is on, owner-approved defaults for delay (1000 ms) and run time (900000 ms), placeholder refusal, worker start guard, neutral default verification UA, runbook docs/runbooks/crawler-settings.md. Crawl flag stays false. No migration; next number: 0024. Open: info URL and crawler domain (no default), Crawl-delay cap, 5xx retries and rate halving (follow-up WO), reaper and dispatch wiring. Review: docs/security-reviews/p1-01d.md.

## 2026-12-06: P1-01E runner politeness

Crawl-delay (capped at 30 s), 5xx and timeout retries (1 s then 4 s), rate halving on the first 429 or 503 and a stop on the second. Opt-in runner options, switched on by `readCrawlerConfig` with the owner-approved values. No migration; next number: 0024. Open: not run live, per-run rate memory only, reaper and dispatch wiring, info URL and crawler domain. Review: docs/security-reviews/p1-01e.md.

## 2026-12-06: WO-X17 public page metadata

Home and free-trial pages (ar, en): unique title and description (new `meta` catalog, 5 keys, Arabic needs native review), absolute canonical, hreflang ar/en/x-default (x-default is the Arabic page, the default language), Open Graph, Twitter card, Organization and WebSite JSON-LD on the home page (name and URL only, from the catalog and APP_URL). Signed-in and auth screens are `noindex`. Self-audit test runs the engine's own checks in-process on the rendered pages (no network, crawl flag untouched). Fixed on the way: the free-trial subtitle was read with `translate` while it holds a `{days}` placeholder; it now uses `translateRaw` before `fillTrialDays`. Open: offline and rate-limited pages are client components and carry no `noindex`; OG image not added (no asset); brand name in JSON-LD is the catalog name, the owner has not set a legal entity name or domain (APP_URL is read as is). No migration; next number: 0024.

## 2026-12-06: G1 staff job overview in production

Migration 0024: `sv_job_overview(user)`, staff only, counts only, definer with fixed search_path and EXECUTE for app_user only. `/admin/jobs` now reads through it in every environment (the production switch-off is removed). Open: staff roles, staff MFA and short session, job retry and cancel. Next migration number: 0025. Review: docs/security-reviews/g1-admin-jobs.md.

## 2026-12-06 G2 retention marks

- Migration 0025, mark-only function, dormant retention queue. No deletes. Real removal is not built.
- Age and cron are config, no code default. Worker not wired.
- Next migration number: 0026.
- Known gaps: log shipping (needs host), staff roles and MFA (owner decisions), job retry/cancel not built.

## 2026-12-06 BL-01 baseline and doc status

- Checked against the repo at 75714f4: `z4.md` is not in the tree; the zero-cost plan is already at `docs/specs/zero-cost-data-plan-unified-v2.md`; `.nvmrc` is 22; the pg_dump test is skipped only when the client major version is below 18, and the CI restore drill covers it.
- Updated stale status text: ADR-004 and ADR-005 are ACCEPTED (2026-12-03) in the build handbook and build plan (note added above the old gating, original kept).
- Not changed: START-HERE-v2.md and the other `-v2` files (corrected copies of owner originals, not edited, C16). Their old commit references stay as written.
- CI on main is the baseline authority; this PR's CI run is the clean-checkout proof.
- Next migration number: 0026.

## 2026-12-06 X15 (partial) and X16 report

- X15: item 1 (shorten STATE.md) skipped by instruction: it conflicts with append-only and zero-delete. Item 2 not applicable: new text carries no message ids, and AGENTS.md is not touched. Item 3 done: update note at the top of full-project-inventory.md. Item 4: START-HERE-v2 and the other -v2 files are already in the repo. Item 5: `docs/product/crosswalk-z-to-p-v2.md` already exists (marked approved by D-01, D-02); no second crosswalk written.
- X16: `docs/reviews/i18n-unused-keys-2026-12-06.md` lists keys not found as literals (heuristic upper bound, nothing removed). `ARABIC_NEEDS_NATIVE_REVIEW` stays true. Reviewer choice is an owner decision.
- Next migration number: 0026.

## 2026-12-06 X18 pre-Beta security review draft

- `docs/security-reviews/x18-pre-beta-draft.md`: self-review, not independent. Open: no real-network SSRF test (blocks live crawl), esbuild moderate advisory (dev only; `pnpm audit --prod` clean), `style-src 'unsafe-inline'` kept with reason, no SBOM tool chosen, pen test is an owner decision. Threat model not updated until audit start exists.
- Next migration number: 0026.

## 2026-12-06 UI-02 English is the default locale

- Owner decision (Dec 6, 15:19, relayed by Main): English is the default site language; Arabic is a full RTL second locale. This supersedes earlier text that says Arabic is the default (including the X17 entry above: "x-default is the Arabic page").
- Changed: `negotiateLocale` falls back to `en` (new exported `DEFAULT_LOCALE`) when there is no saved preference or supported Accept-Language tag; hreflang `x-default` points to the English page. An Arabic browser or an Arabic cookie still gets `/ar`. Geo alone never forces a language (unchanged).
- Not changed: URLs keep the `/en` and `/ar` prefixes and the root still redirects to the negotiated locale. The v4 spec says English at the root (no prefix) and Arabic under `/ar`; that is a bigger routing change (canonical URLs, links, cookie). Open question for the owner: keep the `/en` prefix, or serve English at `/`?
- Docs that still describe Arabic as the default and were not edited (owner originals or older records; edit only with a decision): docs/architecture/global-market-and-i18n.md, docs/product/prd.md, docs/00-master.md, docs/design/ui-ux-p1-product-screens.md, docs/product/semrush-lp-teardown-and-trial-spec.md, docs/product/value-add-differentiation.md, docs/reviews/full-project-inventory.md, ADR-002 mention.

## 2026-12-06 UI-01 foundation: prism tokens, v4 fonts, Tailwind v4 wiring

- Owner go for the UI build: his Dec 6 23:09 message, relayed by Main. Stack confirmation (one line) was requested from him by Main; only Tailwind was added here, no other new dependency.
- Added `tailwindcss@4.3.5` and `@tailwindcss/postcss@4.3.5` (apps/web devDependencies, exact). Published 2026-11-06 (older than 14 days); 4.3.4 and 4.3.5 are the newest allowed, 4.3.5 chosen. License MIT. Maintainers on npm: reinink, adamwathan, malfaitrobin. No install script of its own (the pnpm install ran postinstalls only for esbuild, @parcel/watcher and @swc/core, already allowed). Transitive additions: @tailwindcss/node, @tailwindcss/oxide (native, prebuilt per platform), enhanced-resolve, jiti, tapable, graceful-fs, @alloc/quick-lru, @jridgewell/*. pnpm reported the lockfile passes the supply-chain policy.
- Tailwind is utilities only (no preflight), so current pages look the same. Tokens: `packages/ui/tokens/prism.json` (spec section 3, light only) emitted as `--prism-*` in the generated tokens CSS and mapped in `apps/web/app/tailwind.css`.
- Fonts: Plus Jakarta Sans (Latin) and Readex Pro (Arabic), OFL-1.1, copied from Fontsource 5.3.0 tarballs (2026-07-19); not applied to the body yet. Fonts test updated: Plex pair stays under 120 KB, new pair under 120 KB, OFL texts present.
- Spec colors that fail AA as text (computed): warn #B97A00 on white 3.59, accent-2 #00B8E6 on white 2.33, white on accent-2 2.33. Test pins this: they stay decorative. Gradient buttons with white text fail at the cyan end: needs a design decision before the button component (open).
- Not done: dark theme (not in v4), shadcn/Motion/Recharts/cmdk/Lucide (held until confirmed), locale routing flip (own PR next), shell, screens.
- Next migration number: 0026.

## 2026-12-06 P1-W1 dispatch and reaper wired in the worker

- The worker reads `AUDIT_DISPATCH_*` and `AUDIT_REAPER_*` (three variables each, no code defaults). All three of a job or none; none means dormant. Invalid or partial settings stop the worker at start (names only). No migration, no new dependency. Retention is not wired. Crawl flag unchanged (false).
- Open: the values (cron, min age, margin, limits) are an owner decision and are not recorded; none was invented. Review: docs/security-reviews/p1-w1-workers.md.
- Next migration number: 0026.

## 2026-12-07 P1-W2 retention wired, deployment values recorded

- Worker reads `AUDIT_RETENTION_CRON`, `AUDIT_RETENTION_AGE_DAYS`, `AUDIT_RETENTION_LIMIT` with the same rule as dispatch and reaper (all three or none; none means dormant). Marks only, deletes nothing.
- Approved deployment values recorded in `docs/runbooks/jobs-config.md` (owner "موافق", 2026-12-07 06:20): dispatch every minute, min age 30 s, limit 20; reaper every 5 minutes, margin 20 min, limit 50; retention 90 days at 03:00 UTC daily. The retention LIMIT was not given: open, retention stays off until set. Cron time zone (UTC by pg-boss default) TO VERIFY.
- Also recorded from the same answer: primary button is solid #635BFF with white text (gradient for glow and decoration only); `/en` and `/ar` prefixes stay for now, English at root later before launch; stack approved (shadcn/ui, Motion, Recharts, cmdk, Lucide) with exact pins older than 14 days.
- Next migration number: 0026.

## 2026-12-07 UI-03 approved UI stack added

- Approval: owner "موافق" Dec 7 06:20 (relayed by Main): shadcn/ui, Motion, Recharts, cmdk, Lucide, exact pins older than 14 days (cutoff 2026-11-23), with a license, maintainer and install-script report.
- Added to apps/web (exact): motion 14.14.0 (2026-11-13, MIT, maintainers popmotion, motionone), recharts 3.11.0 (2026-11-17, MIT, maintainers nikolasrieble, ckifer, corkscreewe), lucide-react 1.77.0 (2026-11-20, **ISC**, maintainer ericfennis; the spec flagged NOASSERTION on GitHub, npm says ISC, TO VERIFY the LICENSE file), cmdk 1.1.1 (2025-03-14, MIT), tailwind-merge 3.7.1 (2026-11-19, MIT), class-variance-authority 0.7.1 (2024-11-26, Apache-2.0), clsx 2.1.1 (MIT), @radix-ui/react-slot 1.5.0 (2026-10-12, MIT). Newer versions exist (motion 15.0.1, lucide 1.88.0, recharts 3.11.3) and were skipped by the 14-day rule.
- None of these packages has an install script; the only postinstalls that ran are the already allowed @swc/core and @parcel/watcher. Transitives include framer-motion, motion-dom, motion-utils, @reduxjs/toolkit, react-redux, d3-_, victory-vendor, es-toolkit, immer, several @radix-ui/_, react-remove-scroll and others. pnpm reported the lockfile passes the supply-chain policy. Not checked: a per-transitive licence list (TO VERIFY; no licence tool chosen yet).
- shadcn/ui is copy-in code (MIT): components are written in the repo (`apps/web/components/ui`), the shadcn CLI was not run. First component: Button. Primary is solid #635BFF (token `--prism-accent`) with white text (new token `on-accent`); the gradient is not used for button fills (owner decision).
- Next migration number: 0026.

## 2026-12-07: fix createAuditRun same-key race

- Bug (real, found by CI flake on PR 148): ten identical requests at once could raise ActiveRunExistsError instead of replaying. The loser can trip the one-active index before the key arbiter does. Reproduced locally with a repeated-race test: 2 of 3 runs failed before the fix, 0 of 5 after.
- Fix: insert under a savepoint; on a one-active clash, roll back to it and look the key up. A hit is a replay (created: false). No hit is still ActiveRunExistsError. No assertion was weakened; one stricter test was added.
- Not run: the full CI postgres 18.7 matrix (local embedded PG only).

## 2026-12-07: UI-04 app shell, retention limit

- Shell (packages/ui/patterns/frame.css, app-frame.tsx): prism tokens, sidebar is the inline-start grid column (right in RTL, left in LTR), bottom tab bar under 900px (spec change from 1023px; the old pinned test was rewritten for that), current page marked with aria-current in both navs, skip link now hidden until focused (it had no style at all, and sat in the grid), reduced-motion respected.
- Retention LIMIT is 500 rows per pass (owner "موافق", relayed by Main 2026-12-07 07:24). Recorded in docs/runbooks/jobs-config.md. Retention stays mark-only; it is still set only through deployment env, not a code default.
- Screenshots (docs/reviews/screenshots/ui04-shell-*): rendered from the real AppFrame and frame.css with static HTML in headless Chrome, EN and AR, wide and narrow. NOT a signed-in run of the live app (workspace creation needs a browser driver that is not installed). The active-link state is not visible in them (needs client JS). Language link and sign-out button still show browser-default styling (next PR).
- Not done: collapse button has no icon; Lucide icons come with the next shell step.

- 2026-12-07 CI note: the repeated-race test added in #149 (40 rounds) took about 4.3 s locally and hit the 5 s default timeout on a loaded CI runner (PR 150 run 47749113966, first failure of that check). It now has a 30 s timeout. Assertions unchanged.

## 2026-12-07: UI-05 auth restyle

- auth-screen.tsx (login, signup, forgot, reset, verify, mfa, invite) now renders in a centred prism card with the shadcn-style Button and a new Input (components/ui/input.tsx). Same copy keys, same behaviour; no logic changed. The locale layout header and skip link got Tailwind utilities (skip link was unstyled and visible; now visible only on focus).
- Button: primary, ghost and danger now carry a transparent 1px border, because Tailwind v4 here has no preflight and the browser default button border showed.
- Screenshots docs/reviews/screenshots/ui05-auth-*: taken from the BUILT live app (`next build` + `next start`, headless Chrome) for /en and /ar login and signup, wide, plus narrow login. Forgot, reset, verify, mfa, invite were NOT screenshotted. Submitting forms was not exercised (no database in this run), so error and success states are UNVERIFIED visually.
- KNOWN BUG, not fixed: the signup terms label shows the raw placeholders {terms} and {privacy} (packages/i18n/messages/*/auth.json line 84). There are no terms or privacy pages to link to. Needs the owner (legal pages) before launch.
- The language menu button in the header still has the browser-default look (next PR).

## 2026-12-07: UI-06 Sites page

- apps/web sites page restyled: add-site form in a prism card (Input, solid violet Button), each site a card link with the domain (LTR) and a status Badge, dashed empty state. Same copy keys, same actions, same roles. New components/ui/badge.tsx (text colours limited to AA-safe tokens; test pins it).
- NOT screenshotted. The page needs a signed-in workspace and a database, and workspace creation needs a browser driver that is not installed here. UNVERIFIED visually: layout in EN and AR, the empty state, the error state. The Tailwind classes use logical utilities only (lints pass). To get screenshots, a seeded signed-in run is needed (owner or a later task).
- Known, not fixed: the page renders its own main#main inside the shell's main#main (duplicate id, nested main). Existing before this PR; fix with the shell wiring PR.

## 2026-12-07: Arabic review status (owner statement)

- Owner says Arabic review done on Dec 7 (WhatsApp 07:59, relayed by Main). Scope not stated; likely the auth screens, which were sent to him just before. This does NOT cover all Arabic copy. The native-review item stays open for everything else until he names what was reviewed. No copy was changed because of it.

## 2026-12-07: UI-07 Site detail, seeded screenshot run

- Site detail page restyled (header with domain and status Badge, audit link as a secondary Button, verification card with the DNS/file/meta instructions in a shaded block, method select, archive section with a danger Button). Same copy keys, actions and roles.
- New scripts/seed-screenshots.ts (TEST-ONLY, LOCAL-ONLY): throwaway Postgres, built app, fake user through the real auth API (the "email" is a file in apps/web/tmp/mail), a fake workspace and three example.test sites seeded into the throwaway database as its admin role, then headless Chrome with that session. Run: `pnpm build` then `npx tsx scripts/seed-screenshots.ts`. Nothing is sent anywhere; the crawl flag is untouched. It writes docs/reviews/screenshots/ui07-*.png and drops the database when done.
- LIVE screenshots (built app, signed in, EN and AR, wide and narrow): Sites list, Site detail verified, Site detail pending with a DNS challenge. Not captured: empty state, error states, viewer (read-only) role, archived site, form submit results.
- Found in the live run, NOT fixed here: the locale layout header (lockup and language button) still shows above the shell, so the signed-in pages have two headers and two language buttons; the command palette trigger and the language and logout controls are browser-default buttons; the pages render main#main inside the shell main. Next PR: wire these into the shell.

## 2026-12-07: UI-08 shell wiring

- The page-level header, lockup and skip link in app/[locale]/layout.tsx now render only on pages outside the signed-in shell (components/site-header.tsx: PublicOnly, usesPublicHeader; a test pins which paths). Signed-in pages no longer show two headers or two language buttons.
- The command palette trigger moved into the shell header next to the language menu and sign out. Header controls are styled as pill buttons on prism tokens in packages/ui/patterns/frame.css.
- Pages under (app) no longer render their own main#main (now plain divs, plus components/workspace-screen.tsx), so the shell's main is the only main. Duplicate id fixed. Page tests still pass.
- Screenshots (ui08-_, 12 files): live seeded run, same three screens as UI-07, EN and AR, wide and narrow. scripts/seed-screenshots.ts now takes SHOT_PREFIX (default "shot"). The ui07-_ files stay as they were (zero-delete).
- Not covered: Today, Credits, Settings, Members, onboarding, admin pages in the live run; empty, error and viewer states.

## 2026-12-07: X02a pg-boss install error handler

- packages/jobs/src/boss.ts: installQueues no longer swallows pg-boss `error` events. It calls an `onError` reporter; the default writes only the error name and code to stderr (never the message, which can carry a connection string). A failing reporter cannot hide the original failure. Test: packages/jobs/src/boss-errors.test.ts (message with a fake credential is not printed).
- The runtime worker already logs queue errors through the redacting core logger (apps/worker/src/boss-errors.ts).
- Found, NOT fixed here (next PR, X02b): the login and signup throttle in apps/web/lib/auth-service.ts still uses InMemoryThrottleStore, so limits reset on restart and do not span instances. The Throttle class is synchronous; moving it to Postgres needs an async store, a migration (0026) and a security review.

## 2026-12-07: X02b shared auth throttle

- Login, signup and reset throttling now use Postgres (migration 0026, table auth_throttle, three SECURITY DEFINER functions, no DELETE). apps/web/lib/auth-service.ts uses PgThrottleStore. The Throttle interface is async. Details and negative tests: docs/security-reviews/x02b-throttle.md.
- Behaviour and policy numbers are unchanged. A database error now makes login fail (500), never run unthrottled.
- X02 is now done except: no audit row for every queue error (logged only), and rows in auth_throttle are never cleaned up (needs a reviewed job). Next DB migration number is 0027.

## 2026-12-07: P1-05 start-audit button and states

- Audit page (sites/[siteId]/audit): owners and admins get a Start button (verified sites only; disabled with the reason otherwise; disabled while a run is waiting or running). Viewers see why they cannot start. Cancel button for a waiting or running run. Server actions in audit/actions.ts take the actor from the session and the workspace from the URL slug; the form only carries a one-per-render idempotency key (a double click returns the same run) and the run id for cancel. The service and the database check the role again.
- States come from the database: waiting, running (with the real page count, no percentage), finished, did not finish (fixed text per failure code), canceled, none yet. A waiting run says plainly that it stays waiting if audits are not switched on. Recent runs list (last 5, new read `recentRuns`, tenant-scoped). Refresh is a link (no polling). Errors and notices are fixed codes in the URL, looked up in a closed list.
- Starting only creates the run. AUDIT_CRAWL_ENABLED stays false. Nothing is crawled. Live seeded run: pressing the real button created a queued run in the throwaway database (screenshot ui09-audit-started-en-wide).
- LIVE (seeded, EN and AR, wide and narrow): audit page with no audit yet, on a pending site (button disabled), with a waiting run (cancel shown). One click-through (EN wide).
- NOT covered: completed results and failed state in the live run (unit-tested only), viewer view live, the page is not restyled on prism tokens yet (plain headings and links), no axe test (WO asked for one), no polling. New Arabic strings (audit.page.start, notice, error, history, status) need native review.

## 2026-12-07: owner files added as drafts, owner decisions recorded as open

- Added (new files only): `docs/legal/owner-draft-2026-12-07-terms-privacy-faq-ar.{md,docx}`, `docs/governance/owner-memo-2026-12-07-decisions-and-policy-ar.{md,docx}`, `docs/product/owner-docs-outdated-notes-2026-12-07.md`. Both files are owner-approved drafts of Dec 7, not legal advice, need Saudi lawyer review, not published. The text is not edited.
- Differences against the code (audit Start button since PR 158, Postgres throttle since PR 157, 7-day versus 14-day trial, and more) are in the outdated-notes file.
- Source for every item below: the two files above. All are OPEN (no decision recorded):
  1. Operating legal entity: full legal name, registration or licence number, country, registered address, governing law and court or dispute method, which language wins (memo suggests Arabic as the reference text).
  2. Contact addresses: legal, support, privacy and rights requests, security reports, and who watches each. Regulator name and complaint route after legal check; data protection officer if needed.
  3. Providers and data locations: hosting, database, email, monitoring, analytics, payment, AI; where data and backups sit; transfers outside Saudi Arabia and their safeguards. Memo prefers a Saudi region only if proven.
  4. Plans, prices, currency (SAR suggested), tax and invoices (VAT, ZATCA), payment provider (Paddle, Tap, Moyasar are candidates in the payments design, none chosen), billing terms. Memo suggests plan shapes Solo, Agency, Business and no price numbers yet.
  5. Cancellation and refund policy (memo marks it reserved for the owner) and what a "credit" means. Memo suggests hiding the credits screen until defined.
  6. Trial: keep, change or hide the 7-day page; memo proposes a later 14-day no-card trial after the first successful audit.
  7. Closed pilot of 6 to 8 weeks with agencies and in-house teams, and its entry gates (working audit start to result, crawler safety test, email, support, real backups).
  8. Support: channel, hours, language, first-reply target (memo suggests 2 working days, best effort), who owns it.
  9. Staff access to customer data: who, which data, MFA, access logging, break-glass (none of this exists yet).
  10. Audience: 18 or older, business use only, first market Saudi Arabia, Gulf and EU later.
  11. Retention and backups: confirm ADR-011 (90 days, 14 days) as publishable only after it is built and proven; wording for deletion and backup expiry; RPO 24 hours and RTO 48 hours are memo proposals only.
  12. Cookies and analytics: confirm only session and language cookies, no analytics, marketing emails opt-in only.
  13. GEO and AI: stays closed until an allowed data source, a labelled Arabic and English test set and provider terms are approved; no training on customer data by default.
  14. Alerts: email only at first; which messages, which can be switched off.
  15. Saudi lawyer review of terms, privacy, cookies, transfers, e-commerce, VAT, liability limits (this is also decisions 9 and 26 in the earlier batch).
- Not done in this PR: using the legal draft text on the X04 pages (next PR, behind the same gate).

## 2026-12-07: X04 legal routes behind an approval gate

- New pages /{en,ar}/terms, /privacy, /contact (components/legal-page.tsx). They show the section headings from docs/legal/terms.md and privacy.md (catalog namespace legal) with "Text to be added after legal review" under each. No legal text was written and nothing claims compliance. Contact shows "Contact details will be published here soon": no address, no form (owner decision 28 is open).
- Gate: LEGAL_PAGES_APPROVED (apps/web/lib/legal.ts, only the exact value "true" counts, default false, documented in .env.example). While not approved: draft banner and noindex on the pages, and public sign-up is closed in production (the sign-up page shows the paused text, /api/auth/signup answers 503 auth.signup_paused, login is untouched). Outside production sign-up stays open. Turning it on is a deploy change by the owner after the text is approved.
- The sign-up checkbox now links to /terms and /privacy (the raw {terms} and {privacy} are gone). Link words are new catalog keys (signup.termsLink, signup.privacyLink).
- Public header set now includes terms, privacy, contact.
- LIVE (seeded, EN and AR, wide and narrow): terms, privacy, contact, sign-up with real links. NOT live: sign-up closed state in production (unit tested: gate, route 503, screen), approved state without banner (unit tested), cookies page and subprocessors page (drafts exist in docs/legal, no routes yet), no axe test. The public header language button is still browser-default styling.
- Open owner items: the legal text and review (decisions 9 and 26), contact method (decision 28). Arabic strings need native review.

## 2026-12-07: owner legal draft text on the X04 pages (still behind the gate)

- Source: `docs/legal/owner-draft-2026-12-07-terms-privacy-faq-ar.md` (owner-approved draft, not legal advice, needs Saudi lawyer review). `scripts/build-legal-content.mjs` reads it and writes `apps/web/content/legal-draft-ar.json`. A test fails if the JSON and the draft differ. Run `node scripts/build-legal-content.mjs` after any change to the draft.
- What the pages show: the 16 terms sections and 12 privacy sections of the draft, Arabic only (the page is marked lang ar and dir rtl, with a short line in EN or AR saying the text is Arabic only). The text is not rewritten.
- What is left out, on purpose (61 paragraphs): every paragraph that still has a fill-in marker, every note written for the drafter, and every statement about the code or the repository. A section with nothing left shows "text will be added after legal review". A test fails if a marker or a drafter word ever appears in the served JSON. Result: the pages are incomplete (for example operating entity, contact, hosting, retention periods, cookies, support, governing law are not shown).
- The FAQ and the internal verification note of the draft are not served: nearly every answer is about the state of the code or has a fill-in.
- Still behind the gate: draft banner, noindex, sign-up closed in production until `LEGAL_PAGES_APPROVED=true`. Before the owner turns it on, the missing paragraphs must be filled in the draft (facts from the owner and the lawyer) and the JSON rebuilt. Turning the switch on with the current text would publish terms without an entity, address, contact or governing law.
- Not done: English text (the memo says do not publish English before legal and language review), axe tests, native Arabic review.

## 2026-12-07: X07 crawler information page

- New page /{en,ar}/crawler (components/crawler-page.tsx, lib/crawler-info.ts, catalog namespace crawler). It says: the crawler is switched off today; why it visits; verified sites only; what it fetches (same site, within page, depth, time and size limits); what it does not do (no sign-in, no forms, no redirect to another host); robots.txt first; one request at a time with a wait (default 1 s, owner-approved); how to stop it (a robots.txt rule for the crawler name); how to tell it is us (user agent carries the name and the address of this page); contact.
- No production default name. The name and the user agent are shown only when CRAWLER_NAME (and CRAWLER_INFO_URL for the user agent) pass the same checks the worker uses (`readCrawlerConfig`). Otherwise the page says the name has not been published. The owner-approved name RasadBot is not in the code. Test: no default, placeholders treated as unset, user agent format `<name>/<version> (+<info url>)`.
- Gate: same switch as the legal pages (LEGAL_PAGES_APPROVED): draft banner and noindex until it is "true". The public header is used on this page.
- Left out on purpose, because the code does not do it yet: Crawl-delay handling and retry and backoff claims (runbook crawler-settings, "Not built yet"). The page makes no claim about them.
- Open: crawler domain and info URL (owner), contact details (decision 28), native Arabic review. The check that a real request carries this user agent is part of enabling the crawl (P1-GOLIVE), not this PR.

## 2026-12-07: axe accessibility tests (X13, first part)

- New dev dependency: axe-core 4.14.1 (exact pin, released 2026-11-16, 21 days old). Licence MPL-2.0 (weak copyleft, test-only, not shipped to users; recorded here for the owner).
- apps/web/components/a11y.test.tsx runs axe on the rendered markup (jsdom) of: terms, privacy, contact, crawler, login, sign-up, forgot, each in EN and AR. Any violation fails. A self-check test proves axe reports an unlabelled input and an image without alt. Colour contrast and region rules are off in jsdom: contrast stays covered by `pnpm --filter @seo-geo/ui contrast` on the tokens.
- NOT done in X13, with the reason: the Playwright browser run (journeys, four projects, visual regression) needs a new CI job, which means editing `.github/workflows`. The agent token cannot push workflow files and has no Actions write, so this needs the owner or a token with that scope. Local Chrome exists in the sandbox, so a Playwright spec could be written and run locally, but it would not be a CI check. The signed-in screens (shell, audit, sites, members, settings) have no axe test yet: they need server data.

## 2026-12-07: own-data export (X05a)

- New: a signed-in user can download a JSON file of their own data from the settings page (a password field and the button "Download my data"). Route: POST /api/account/export. Read only: nothing is deleted or changed.
- Content: the account (id, email, verification time, display name, language, digit system), their sessions (device text, times; no token, no hashed address), the workspaces they belong to with their role, the sites they added, the audits they started, and the audit events they caused. Not included: other members (names, emails, rows), password hash, credit ledger and findings of the workspace (workspace data, not personal data; left out of v1).
- Safeguards: same-origin check, session from the cookie only (the user id never comes from the form), password confirmed again, wrong passwords throttled per account, 3 exports per hour per user (RULES.dataExport, TO VERIFY with the owner), `Cache-Control: no-store`, one audit row "account.export" per workspace so admins can see that a member exported their data. Review and negative tests: docs/security-reviews/x05a-export.md.
- Not built, still blocked on owner decisions: account deletion (X05b): grace period, workspace ownership policy, the change to the archive-only rule (decision 10) and the legal opinion D-18.
- Gaps: the file is sent at once (no email link, no async job). Accounts with no password cannot export (sign-up requires a password today). The file does not list credit entries the user caused. Arabic copy for five new keys needs native review.

## 2026-12-07: browser end-to-end tests (X13b)

- New workspace app/e2e (@seo-geo/e2e): Playwright 1.65.1 (exact pin, released 2026-11-13, 24 days old, Apache-2.0) and axe-core 4.14.1 (same pin as apps/web). Chrome comes from the machine (`channel: "chrome"`), so nothing is downloaded. Run after `pnpm build`: `pnpm e2e:browser` (scripts/e2e-browser.ts starts a throwaway PostgreSQL, or the CI container, applies the migrations, starts the built app with the file mailbox and runs the tests, then tears down).
- Four projects: {ar, en} x {desktop 1280, mobile 390}. No retries. Traces and screenshots of failures go to apps/e2e/artifacts (git-ignored) and are uploaded by the CI job on failure.
- Tests: (1) the main journey in each project: sign-up, verify by the mailed link (second use refused), wrong password refused, sign-in, first workspace, settings page axe, save profile, own-data export (wrong password refused, right one downloads a file with the email and workspace, no hash), language switch by click with direction change, sign-out and the old session refused. (2) Eight public and sign-in pages: status, lang, dir, a title, axe. Serious or critical axe violations fail (colour contrast stays with the token check).
- The new CI job `browser-e2e` in .github/workflows/ci.yml runs it (same postgres image as `checks`). It is NOT a required check yet: branch protection is the owner's (X14).
- Found by the first real-browser run and fixed here: auth and signed-in pages had no <title> (WCAG 2.4.2): the layouts now set the product name; the language button's accessible name did not contain its visible text (WCAG 2.5.3): it now starts with it.
- Found, NOT fixed (small UI changes the owner may want to decide): (a) a failed sign-in is shown as a muted status line, not an alert, and empties the email field; (b) the public header language button has default browser styling (already listed).
- Not done from WO-X13, with the reason: the member-invite journey, add-site and start-audit journeys, the lower-role permission test and visual regression (screens are still being restyled, so baselines would churn); the manual keyboard and screen-reader check stays a human item. axe on signed-in screens covers only settings so far.

## 2026-12-07: owner decision recorded: audience and market order (item 10 of the 15 open owner decisions)

- DECIDED by the owner on 2026-12-07 (WhatsApp, relayed by Main; his words: the content is for all fields, companies, individuals and everything, except minors). This closes item 10 ("Audience") of the list in the section "owner files added as drafts". It is not the same item as "decision 10" in docs/product/owner-decisions-2026-12-06-batch2.md (the archive-only rule), which stays open.
- Audience: everyone, all fields, companies AND individuals. 18 or older only. Minors are excluded.
- Market priority order: 1) United States, 2) Europe and the Gulf, 3) Saudi Arabia, 4) Egypt, 5) any English-speaking country afterwards.
- What this changes in the files: the owner draft terms and memo (docs/legal/owner-draft-2026-12-07-terms-privacy-faq-ar.md, docs/governance/owner-memo-2026-12-07-decisions-and-policy-ar.md) say "business use only" and "first market Saudi Arabia". Those statements are now out of date. The drafts are NOT edited (they are the owner's files). The text served on /terms and /privacy comes from the draft, so it must be updated from the owner's next draft before LEGAL_PAGES_APPROVED is turned on.
- What this does NOT decide (still open, no code change made): how age 18+ is confirmed (a checkbox at sign-up only, or more), the legal opinion for individuals and for the US and EU (consumer rules, privacy law such as GDPR, children's rules), payment and tax by market, and which languages follow Arabic and English. A US-first order also moves the default language question (English is already the default).

## 2026-12-07: owner decision recorded: legal entity stays a placeholder (item 1 of the 15 open owner decisions)

- DECIDED FOR NOW by the owner on 2026-12-07 (WhatsApp, relayed by Main): option 3, keep the operating legal entity as a placeholder until he decides. Status: decided-for-now (placeholder). Still OPEN for a final value: legal name, registration or licence number, country, registered address, governing law and court or dispute method, and which language wins.
- Effect: no entity details are invented or shown anywhere. The legal pages (/terms, /privacy, /contact, /crawler) stay behind LEGAL_PAGES_APPROVED=false (draft banner, noindex, public sign-up closed in production). The paragraphs that need the entity stay left out of the served text. Nothing in the code changes.
- Before the switch is turned on: the owner gives the final entity values, the draft is updated, and `node scripts/build-legal-content.mjs` is run again.

## 2026-12-07: owner decision recorded: contact addresses stay placeholders (item 2 of the 15 open owner decisions)

- DECIDED FOR NOW by the owner on 2026-12-07 (WhatsApp, relayed by Main): option 3, placeholders for the support and privacy emails until the domain and the mail provider are decided. Status: decided-for-now (placeholder), still OPEN for final values: the legal, support, privacy and rights-request, and security-report addresses, who watches each, the regulator name and complaint route after legal check, and a data protection officer if needed.
- Effect: no address is invented or shown. /contact keeps "Contact details will be published here soon" (no address, no form; owner decision 28 of the earlier batch also stays open). The paragraphs of the draft that need an address stay left out of the served text. The /crawler page shows no contact address, and sign-up stays closed in production behind LEGAL_PAGES_APPROVED=false. Nothing in the code changes.
- Before the switch is turned on: the owner gives the domain and mail provider, then the final addresses; the draft is updated and `node scripts/build-legal-content.mjs` is run again.

## 2026-12-07: owner decision recorded: providers and data locations stay placeholders (item 3 of the 15 open owner decisions)

- DECIDED FOR NOW by the owner on 2026-12-07 (WhatsApp, relayed by Main): option 3, placeholder until the providers are chosen. No provider names and no countries in the served text. Status: decided-for-now (placeholder), still OPEN for final values: hosting, database, email, monitoring, analytics, payment and AI providers, where data and backups sit, transfers outside Saudi Arabia and their safeguards.
- Check made today on the served legal text (apps/web/content/legal-draft-ar.json): no provider name (cloud, database, email, payment or AI company) and no data-location country appears. One generic sentence remains in the privacy text: it says transfers of personal data outside the Kingdom follow the Saudi transfer regulation. It names no provider and no hosting country, but it does assume Saudi law applies. It is the owner's draft text and is left unchanged; the owner or the Saudi lawyer should confirm it (it also depends on the audience decision of today, where the first market is now the United States and Europe).
- Effect: nothing in the code changes. The /terms and /privacy pages stay behind LEGAL_PAGES_APPROVED=false.

## 2026-12-07: owner decision recorded: prices vary by country, shown on the home page and a pricing page (item 4 of the 15 open owner decisions)

- DECIDED by the owner on 2026-12-07 (WhatsApp, relayed by Main). His words in substance: prices vary by country; they must be clearly visible on the home page and on a dedicated pricing page. So the terms carry no price numbers and point to the pricing page.
- Still OPEN, not decided: the actual prices per country, currencies, tax and VAT handling and invoices, how the visitor's country is determined, the plan shapes, the payment provider, and billing terms.
- Effect on the code: none today. No pricing page, no price on the home page and no payment code are built, and none will be without the owner's word (standing rule: no payments, no real payment code). A catalog namespace `pricing` exists from earlier work; nothing in it is shown. Terms text: any price or fee number in the owner draft must stay out of the served text; the terms point to the pricing page once it exists.

## 2026-12-07: owner decision recorded, PROVISIONAL: cancellation and refund (item 5 of the 15 open owner decisions)

- Owner answer on 2026-12-07 (WhatsApp, relayed by Main): "1", given right after Main's question. Meaning of option 1 as relayed by Main: the customer can cancel at any time; the cancellation takes effect at the end of the current billing period; no refund for the period already paid.
- Status: PROVISIONAL. The answer was a bare "1", and Main is confirming it with the owner. Treat it as decided only after Main says "confirmed". Until then nothing is written into the terms.
- Not decided: refund exceptions required by law (for example consumer rights for individuals in the United States, Europe and the Gulf, now that individuals are in the audience), what happens to data and credits after cancellation, and the meaning of a "credit" (item 5 also covers it).
- Effect on the code: none. No billing exists. The legal text must not state this rule until the answer is confirmed and the legal review has looked at it.

## 2026-12-07: owner decision CONFIRMED: cancellation and refund (item 5), replaces the provisional entry above

- CONFIRMED on 2026-12-07 (relayed by Main): the owner's "1" was a direct reply to the cancellation and refund question. DECIDED: the customer can cancel at any time; the cancellation takes effect at the end of the current billing period; no refund for the period already paid.
- Still open: refund exceptions required by law (consumer rights for individuals), what happens to data and credits after cancellation, the meaning of a "credit", and the legal review of the wording. The rule is not written into the served terms yet: the owner draft text and the Saudi lawyer review come first. No billing code exists.

## 2026-12-07: owner decision: free trial (item 6), DECIDED in part

- DECIDED (owner, relayed by Main): the trial lasts 7 days, with limited credits, and asks for no card or payment details.
- Accepted with it (structure only): small fixed credits, a small page cap per audit, the trial ends when the credits run out, email verification is required, one trial per account.
- Open: the exact credit amount and the exact page cap (config only, never invented); the number of free sites (Main proposed 1, awaiting the owner's answer). The live page already says 7 days, so no copy change. No trial code or billing code is built.

## 2026-12-07: owner decision: free trial (item 6), SUPERSEDES the entry above: NO free trial (provisional)

- DECIDED (owner words relayed by Main: "الغي التجربه", cancel the trial): there is no free trial. PROVISIONAL until Main confirms the owner's reading. The 7-day, limited-credits and no-card terms in the entry above are void if confirmed.
- Nothing served has changed. Removal should be one clean step once confirmed. Every place that mentions the trial today:
  - Served pages (apps/web): app/[locale]/free-trial/page.tsx, app/[locale]/page.tsx (home), app/[locale]/(auth)/signup/page.tsx, components/site-header.tsx (+ test), components/trial-banner-host.tsx, app/[locale]/(app)/layout.tsx (+ test), app/sitemap.ts, app/robots.ts.
  - UI patterns: packages/ui/patterns/trial-landing.{tsx,css,test.tsx}, trial-banner.{tsx,test.tsx}; mention in packages/ui/motion/motion.test.tsx.
  - Config and code limits: packages/config/trial.defaults.json (enabled true, lengthDays 7, requireCard false, limits incl. sites 1, auditPagesPerRun 500, fullAuditsPerTrial 2), trial.ts, trial.test.ts, package.json and tsconfig entries; packages/core/src/trial-events.ts (+ test); trial plan row in packages/db/src/sv-providers.integration.test.ts; packages/auth/src/auth.integration.test.ts.
  - Email: packages/providers/src/email/{templates/trial.ts, catalog.ts, types.ts, preview.ts, messages/en.json, messages/ar.json, templates.test.ts, snapshot}, packages/providers/src/index.ts.
  - i18n keys: packages/i18n/messages/en/trial.json, meta.json (freeTrial) in all 10 locales, email.json (trial keys) in all 10 locales. The "beta" word in ar/common.json is unrelated.
  - Docs: docs/product/{semrush-lp-teardown-and-trial-spec,owner-decisions-v2,decisions-addendum-2026-12-03,master-implementation-plan-v2,executable-implementation-backlog-ar,owner-docs-outdated-notes-2026-12-07}.md, docs/architecture/{payments-architecture,mcp-and-ai-integrations}.md, docs/specs/{zero-cost-data-plan-unified-v2,search-visibility-spec,geo-eval-dataset-spec}.md, docs/qa/qa-matrix.md, docs/build/work-orders/remaining-v2.md.
  - Not found in the served legal draft text (apps/web/content/legal-draft-ar.json).
- Removal touches the catalog key count (779) and the key-count test, the browser e2e journey and public-pages tests (free-trial page), and the sitemap. Plan those together in the removal PR.

## 2026-12-07: owner decision: free trial (item 6), UNRESOLVED (conflicting replies)

- UNRESOLVED. Supersedes the "decided in part" and "NO free trial (provisional)" entries above; neither stands until the owner answers. Replies relayed by Main: at 13:34:55 "cancel the trial", at 13:35:30 "one site only" (to the site-count question). Main is asking which one stands.
- If it ends up a trial: 7 days, limited credits, no card, one site. Open: credit amount, page cap.
- If it is cancelled: use the removal inventory in the entry above.
- Nothing served has changed.

## 2026-12-07: owner decision: free plan instead of a trial (item 6), DECIDED

- DECIDED (owner, relayed by Main as FINAL): no timed free trial. There is a free plan: one site only, a fixed usage limit, no card. It must show results strong enough to make the customer subscribe on day one. This supersedes the three earlier item 6 entries above.
- Open: the exact limit (credits, pages per audit, number of audits; config only, never invented); which results the free plan shows and which it hides; abuse controls (email verification and one plan per account were mentioned earlier, not confirmed for this version).
- Rewording: every place that says "7-day trial" or "free trial" is listed in the removal inventory entry above and can be reworded to "free plan" in one step. Nothing served has changed; wording waits for Main to confirm it with the owner. Code keys (trial.defaults.json lengthDays, graceDays, trial-events, the trial plan row) assume a time limit and need a design pass, not only a rename.

## 2026-12-07: owner decision: closed pilot (item 7), DECIDED

- DECIDED (owner answer "2", relayed by Main): no closed pilot. The launch is public directly, with no invite-only phase.
- Consequence for the plan: with no pilot, the launch gates carry the full weight: legal approval (LEGAL_PAGES_APPROVED), security review, monitoring, and backups. P1-GOLIVE stays blocked on the owner items and these gates. No code changes from this decision.

## 2026-12-07: owner decision: support (item 8), DECIDED

- DECIDED (owner answer "1", relayed by Main): support is by email only. Replies come within business days, with no specific number promised (no hour or day SLA in any served text).
- Open: the support email address (belongs to the contacts placeholder, item 2) and the definition of business days. No code changes from this decision.

## 2026-12-07: owner decision: staff access (item 9), DECIDED

- DECIDED (owner answer "2", direct reply, relayed by Main): staff access is for a limited team, with role-based permissions and MFA.
- Open: which roles exist, who is on the team, and audit logging of staff access. No code changes from this decision.

## 2026-12-07: owner decision: retention (item 10 of the 15), DECIDED-FOR-NOW (placeholder)

- DECIDED-FOR-NOW (owner answer "3", relayed by Main): placeholder until the deletion grace period and the workspace ownership policy have legal input. Still open.
- No retention numbers in served text. X05b deletion stays blocked on this, the archive-only rule change, and legal opinion D-18. No code changes.

## 2026-12-07: owner decision: cookies, DECIDED

- DECIDED (owner answer "1", relayed by Main): necessary cookies only (session and language). No consent banner now. Revisit and add a banner if analytics or ads are ever added.
- Consequence: no analytics or advertising scripts may be added without a new owner decision. The cookies page still has no route (known gap). No code changes.

## 2026-12-07: owner decision: GEO/AI results wording (item 12), DECIDED (approved text)

- DECIDED: the owner asked Main to write the wording and approved it ("موافق"). Approved text, verbatim as relayed by Main (colloquial Arabic). The first two sentences are product copy. The last sentence is the legal disclaimer.

> رصد بيوريك بالظبط فين موقعك واقف في نتائج البحث وفي إجابات الذكاء الاصطناعي، وبيحولها لخطوات واضحة مرتبة بالأولوية تعرف تنفذها فوراً. التغييرات بتتقاس وبتتابع من فحص للتاني، فتشوف أثر شغلك بنفسك. ولأن محركات البحث والذكاء الاصطناعي بتغير إجاباتها باستمرار وخارج سيطرة أي أداة، رصد بيقدم لك التحليل والتوصيات اللي ترفع فرصك، من غير ضمان لترتيب أو ظهور بعينه.

- Formal-register adaptation for the GEO/AI clause of the terms draft (same meaning: analysis and recommendations only, no guarantee of ranking or visibility). NEEDS native Arabic and legal review before use:

> يُظهر رصد موضع موقعك في نتائج البحث وفي إجابات أنظمة الذكاء الاصطناعي، ويحوّل ذلك إلى خطوات واضحة مرتبة بحسب الأولوية يمكنك تنفيذها فورًا. وتُقاس التغييرات وتُتابع من فحص إلى آخر لترى أثر عملك بنفسك. ولأن محركات البحث وأنظمة الذكاء الاصطناعي تغيّر إجاباتها باستمرار وخارج سيطرة أي أداة، يقدّم رصد التحليل والتوصيات التي ترفع فرصك، دون ضمان لترتيب أو ظهور بعينه.

- NOT published and NOT added to the served legal JSON: apps/web/content/legal-draft-ar.json is built from the owner draft without rewriting (scripts/build-legal-content.mjs), and the legal pages stay behind LEGAL_PAGES_APPROVED=false. The clause goes into the terms draft source in a later step, together with the limits of liability and warranties text that still needs the legal advisor. Marketing sentences are for product copy only. The /geo page is still unavailable, so the claim must not be shown as a live feature.

## 2026-12-07: owner decision: notifications (item 13), DECIDED

- DECIDED (owner answer "1-2", relayed by Main): by default only service and security emails are sent. No marketing email without explicit consent. In addition, result alerts (ranking change, audit finished) are sent once the user enables them, when those are built.
- Open: the alert list, frequency and opt-out controls (the notification preferences page does not exist yet). No email-sending code for alerts is built; existing alert templates remain design material only.

## 2026-12-07: owner decision: lawyer review before opening (item 15 of the list), DECIDED

- DECIDED (owner answer "1", relayed by Main): the legal pages and public sign-up do NOT open before a lawyer has reviewed them. LEGAL_PAGES_APPROVED stays false until then. This completes the owner decision list.
- Open: who the lawyer is and the scope (terms, privacy, cookies, transfers, e-commerce, VAT, liability limits). No code changes.

## 2026-12-07: summary of the 15 owner decisions (list in "owner files added as drafts")

The numbers below are the list numbers in that section. Main's per-message item numbers differ for some entries, so match by topic.

| #   | Topic                        | Status                                                                                                    | Still open (values the owner must supply)                                                                              |
| --- | ---------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| 1   | Legal entity                 | placeholder                                                                                               | name, registration number, country, address, governing law and court, winning language                                 |
| 2   | Contacts                     | placeholder                                                                                               | legal, support, privacy, security addresses, who watches each, regulator and complaint route, DPO if needed            |
| 3   | Providers and data locations | placeholder                                                                                               | hosting, database, email, monitoring, payment, AI providers; data and backup locations; transfer safeguards            |
| 4   | Plans and prices             | decided (prices vary by country, home page and pricing page, no numbers in terms)                         | amounts, currencies, tax/VAT and invoices, how the visitor's country is determined, payment provider, plan names       |
| 5   | Cancellation and refund      | decided (cancel any time, end of billing period, no refund for paid period)                               | legal refund exceptions, data and credits after cancellation, meaning of a "credit"                                    |
| 6   | Trial                        | decided: free plan, 1 site, fixed limit, no card (not a timed trial)                                      | the exact limit (credits, pages per audit, audits), what results show or hide, abuse controls, wording on served pages |
| 7   | Closed pilot                 | decided: none, public launch                                                                              | none (launch gates carry the weight)                                                                                   |
| 8   | Support                      | decided: email only, replies within business days, no number promised                                     | support address, definition of business days                                                                           |
| 9   | Staff access                 | decided: limited team, roles, MFA                                                                         | which roles, who is on the team, audit logging of staff access                                                         |
| 10  | Audience                     | decided: everyone, 18+, no minors; market order US, Europe+Gulf, Saudi, Egypt, English-speaking           | how 18+ is confirmed                                                                                                   |
| 11  | Retention and backups        | placeholder                                                                                               | deletion grace period, workspace ownership policy, legal input, backup policy and RPO/RTO                              |
| 12  | Cookies and analytics        | decided: necessary cookies only, no banner now                                                            | none now (revisit if analytics or ads are added)                                                                       |
| 13  | GEO and AI                   | wording decided (approved text, adaptation needs review); feature stays closed                            | allowed data source, labelled test set, provider terms                                                                 |
| 14  | Alerts and notifications     | decided: service and security emails by default, no marketing without consent, result alerts when enabled | alert list, frequency, opt-out controls                                                                                |
| 15  | Lawyer review                | decided: nothing opens before review                                                                      | lawyer and scope                                                                                                       |

Other open items outside the list: the "outside the Kingdom" transfer sentence in the privacy draft assumes Saudi law; X05b deletion stays blocked (grace period, ownership policy, archive-only rule change, legal opinion D-18); old GitHub token revocation is the owner's.

## 2026-12-07: UI slice: settings and members restyle, workspace section tabs

- Settings and Members pages use the v4 card style. New shared blocks in apps/web/components/ui: card.tsx (PageFrame, Section, Notice) and select.tsx. Buttons, inputs and selects now inherit the page font.
- New workspace tab bar (Sites, Members, Settings) from the /w/[ws] layout, with aria-current on the current section. New catalog key nav.workspace (Arabic wording needs native review; 780 keys now).
- Credits is deliberately NOT in the tabs: what a "credit" means is an open owner decision (item 5).
- Behaviour unchanged: same forms, actions, selectors and roles. Browser tests pass (ar-mobile run).
- Known gaps: the left sidebar still lists only Today and Sites; the credits page and the remaining restyles (Today, onboarding, audit results, empty/error states, Lucide icons) are not done.

## 2026-12-07: UI slice: Today page with real data

- The workspace Today page now shows real data only: a next-best-action card (admins and owners only: add a site, then invite a teammate), a setup checklist (account, email, workspace always done; site and invite from real counts), the workspace's sites with status, the credit balance when the ledger can be read, and the member count. Logic in apps/web/lib/today-view.ts with tests. Today is added to the workspace tab bar.
- No invented numbers. Two-step verification and preferences steps are left out of the checklist because nothing records them. The old mock scenarios and archive button are gone from Today (the credits page still uses WorkspaceScreen).
- Known gaps: checklist state is a symbol-only badge (screen readers get no word, needs a catalog key); no audit insights yet (audit crawl is disabled); the greeting and sky cards in the catalog are unused; the left sidebar still lists only Today and Sites; Arabic wording reuses existing catalog text.

## 2026-12-07: owner decision: plan prices (item 4, amounts), DECIDED

- DECIDED (owner "موافق" on this exact table, relayed by Main): billing currency is USD everywhere; the monthly amount varies by the visitor's country group. A free plan exists: 1 site, fixed limit, no card.

| Country group                      | Basic | Pro | Agency |
| ---------------------------------- | ----- | --- | ------ |
| USA and English-speaking countries | 29    | 79  | 199    |
| Europe and Gulf                    | 25    | 69  | 179    |
| Saudi Arabia                       | 19    | 49  | 129    |
| Egypt                              | 9     | 25  | 69     |

- Caveat the owner knows: these are estimates from market research, and the real cost per audit is still unknown.
- Open: tax/VAT, how the visitor's country is determined, an annual discount, the payment provider, the plan limits (credits; depends on the meaning of a "credit"), and which countries belong to each group (the English-speaking list, the Gulf list).
- Use: these are the real list prices for the pricing page and the home pricing section. Plan limits show as placeholders. No payment code, no checkout, nothing published or deployed. The terms text still carries no numbers.

## 2026-12-07: UI slice: pricing page and home pricing section

- New public page /pricing: the free plan card (1 site, fixed limit, no card) and a table of the owner's list prices (USD, monthly) for the four country groups. Prices live in apps/web/lib/pricing.ts as config, with a test that pins the exact table. Plan limits are shown as a placeholder label. The home page has a short pricing section that links to /pricing.
- All four groups are shown at once. How the visitor's country is determined is open, so nothing is detected or guessed. No checkout, no payment code, no sign-up change.
- Not added to the sitemap or robots allow-list yet (nothing is published). New catalog keys under pricing.* and meta.pricing (799 keys); Arabic text needs native review.
- Known gaps: tax/VAT wording, annual discount, which countries are in each group, plan limits, the free trial page still says "free trial" (pending the reword to "free plan"), and the home hero is still unstyled (its links have default styling; axe passes).

## 2026-12-07: owner decision: trial wording stays "free trial", no time limit

- DECIDED (owner words relayed by Main: "تجرّبه مجانيه", free trial): the customer-facing label stays "free trial / تجربة مجانية", NOT "free plan". Mechanics unchanged: one site, a fixed usage limit, no card, NO time limit. No "7 days" and no end date anywhere. This replaces the "reword to free plan" step in the earlier item 6 entry.
- Done in this change (served and catalog text): the /free-trial subtitle no longer says "for 7 days" (en, ar; the other 8 locales have no text yet). The banner label is now "Free trial" with no day count. The "trial has ended" title and email subjects now speak of the trial limit, not an end date or a day count (ending soon: "close to your trial limit", ended: "reached your trial limit", midpoint: "so far"). The upgrade prompt no longer says "after your trial". The email template for "ending soon" no longer takes or prints a day count. The legal draft text was not touched (it has no trial duration).
- Left on purpose, needs the design pass: code config keys lengthDays and graceDays in packages/config/trial.defaults.json, the TRIAL banner props daysLeft and key names (trial.banner.daysLeft, email trialEndingSoon), packages/core trial-events, the trial plan row in db tests. They assume a time limit. Nothing served reads them (the trial state source returns nothing today). The old docs and specs that mention 7 days are history, not served.
- Arabic wording above needs native review.

## 2026-12-08: owner answers to the 10 open values (WhatsApp, relayed by Main)

Answers keyed to the numbered open-values list. Status per item:

1. Legal entity: LATER. Stays a placeholder (unchanged from the 2026-12-07 entry).
2. Contact addresses: LATER. Stays a placeholder.
3. Providers and data locations: LATER. Stays a placeholder.
4. Prices: DECIDED, approved as recorded (the 2026-12-07 "plan prices (item 4, amounts)" table stands). New requirement: the visitor's country MUST be determined automatically (open build item, not yet implemented). Payment provider: to be researched separately; no payment code meanwhile.
5. Credits (what a "credit" means): the owner delegates this to us; a research proposal is coming and the owner will choose from it. Nothing is invented meanwhile; the Credits page stays a placeholder.
6. Free-trial limits: research and proposal coming; the owner will choose. Limits stay placeholders.
7. Roles and permissions: DECIDED. The Owner role has all permissions, controls all permissions and can grant them to team members.
8. Audience 18+ verification: PENDING. The owner asked what it means; Main is explaining, then will ask how to verify. (Resolved later the same morning; see the next section.)
9. Retention: research and proposal coming; the owner will choose. ADR-011 targets stay unpublished.
10. Lawyer review: the legal department is on the owner's side. Lawyer review stays a gate before legal pages or sign-up open.

## 2026-12-08: owner decision: 18+ verification is a mandatory sign-up checkbox, DECIDED

- DECIDED (owner "موافق", Dec 8, relayed by Main): 18+ verification is a mandatory sign-up checkbox "I confirm I am 18 or older" (self-declaration, no ID check). No new payment or identity code beyond the checkbox. This resolves item 8 of the open-values list above. To be implemented as a small PR with EN/AR screenshots.

## 2026-12-08: owner edit: "خارج المملكة" removed from the privacy text, DONE

- EXPLICIT owner edit instruction (Dec 8, relayed by Main): remove the phrase "خارج المملكة" ("outside the Kingdom") from the privacy text, and its English counterpart if any. Edit in place, keep other text.
- Done, exact changes (before -> after):
  - docs/legal/owner-draft-2026-12-07-terms-privacy-faq-ar.md line 18 (TO FILL note, item 3): "أساس وضمانات أي نقل خارج المملكة،" -> "أساس وضمانات أي نقل،".
  - Same file, section heading (was line 220): "## 5\. الاستضافة والنقل خارج المملكة" -> "## 5\. الاستضافة والنقل".
  - Same file, body sentence (was line 224): "يخضع نقل البيانات الشخصية خارج المملكة للائحة نقل البيانات الشخصية خارج المملكة، ..." -> "يخضع نقل البيانات الشخصية للائحة نقل البيانات الشخصية، ...".
  - apps/web/content/legal-draft-ar.json (rebuilt via scripts/build-legal-content.mjs): privacy section title "الاستضافة والنقل خارج المملكة" -> "الاستضافة والنقل"; the paragraph loses both occurrences the same way.
- Zero occurrences of the phrase remain in the source draft or the served JSON. No served English text contained the phrase (grep: the only English "outside the Kingdom" mentions were the gap notes in this file). The earlier gap note (2026-12-07, "the sentence assumes Saudi law applies") is closed by this edit.
- NOT touched: the internal memo docs/governance/owner-memo-2026-12-07-decisions-and-policy-ar.md still contains the phrase in its list of open items; it is an internal record, not privacy text. Flagged to Main in case the owner wants it changed too.
- Arabic result needs native review; the removal itself is verbatim per the instruction.

## 2026-12-08: owner decision: Paddle as payment provider; trial limits and credit definition; retention (DECIDED, retention pending lawyer review)

- DECIDED (owner "موافق", Dec 8 08:24, WhatsApp reply approving the full research proposal sent 08:19; message id wamid.HBgMOTY2NTY3NzY0Njk0FQIAEhgUM0I4NjYzOTA0NDlBMDg4QTAwQzYA). All three proposals approved.
- Payment provider: Paddle (Merchant of Record: 5% + 50¢ all-in; Paddle collects and remits VAT worldwide, including Saudi 15%; accepts sellers from Saudi Arabia; payout by monthly wire or Payoneer). Fallback if Paddle declines the account: Lemon Squeezy (about 7% + 50¢ effective for international subscriptions). Later, once a Saudi entity exists: add Moyasar or Tap as a local channel (mada about 1%) with local SAR pricing. Stripe stays out (not available to Saudi or Egypt merchants) until a foreign entity exists. DOCS ONLY: no payment code, no checkout, nothing published. Sources are in the research report (stripe.com/global, paddle.com/pricing and help pages, lemonsqueezy pricing/docs, 2checkout pricing, moyasar faqs, tap comparison, hyperpay faq, paymob pricing, ZATCA digital-economy VAT guideline).
- Free-trial limits (within the owner's frame: no card, no time limit, one site, fixed usage limit): 1 site; crawl up to 50 pages per audit, at most about 4 audits per month; the overall score and findings summary are visible, recommendation details show only the first 5, the rest locked (blur plus upgrade prompt); no exports, no alerts, no history (latest run only). These replace the placeholders on the trial and pricing pages in a later slice.
- Credit definition: 1 credit = one page crawled and analyzed (SEO/GEO/AEO for the same page counts as one crawl, not three). Fixed table for other operations: keyword research query = 1 credit; AI visibility check (one LLM query) = 5 credits; competitor report = 10 credits.
- Retention (PENDING lawyer review before legal pages or public sign-up open; complements ADR-011): while the account is active, all data is kept. After cancellation: a 30-day read-only grace period (the customer can re-subscribe or export), then permanent deletion of the workspace and its results from the database, and backups rotate out within 14 more days. Downgrade from paid to free is not deletion: stop new storage, keep the latest results only. The customer's site data and results belong to the customer: export and a delete-my-data button at any time, deletion executed within 30 days at most with written confirmation. Any legal hold or longer retention must be written explicitly in the privacy policy.
- Status of the numbers: the retention values (30 days grace, 14 days backup rotation, 30 days deletion execution) are owner-approved policy but NOT yet implemented (the deletion, retention and backup jobs are still unbuilt per ADR-011) and must not be published before the lawyer review.

## 2026-12-08: owner steering: 18+ verification becomes a Terms clause with ONE checkbox, DECIDED (supersedes the separate-checkbox design)

- DECIDED (owner, Dec 8 08:29, WhatsApp, message id wamid.HBgMOTY2NTY3NzY0Njk0FQIAEhgUM0I3Njg3NTU0QjEzRTYyRTQwNkQA): put the 18+ confirmation into the Terms of Service and keep a single default checkbox (agree to Terms of Service and Privacy Policy). This replaces the separate "I confirm I am 18 or older" checkbox he approved at 08:17 the same morning.
- Implemented in PR #183 (retitled): the terms draft section 2 (الموافقة والأهلية) gained the clause "الخدمة مخصصة لمن يبلغ 18 عامًا أو أكثر... بإنشاء حساب أو الموافقة على هذه الشروط، تقر بأنك تبلغ 18 عامًا أو أكثر، وهذا الإقرار يكفي ولا نطلب إثبات هوية" (needs native review); the served legal JSON carries it (pages stay gated). The sign-up form keeps exactly one checkbox. The separate-checkbox code was removed from that unmerged branch before merge; no adultConfirmed field ships.
- The privacy draft section 10 (الأطفال والقرارات الآلية) still holds a TO FILL marker for audience and minimum age; left for the lawyer review since it is privacy text, not the terms the owner named.

## 2026-12-08: UI slice: auth pages check (login, forgot, verify, mfa)

- Checked the auth pages visually (seeded local run, en+ar, wide+narrow). Login and forgot are properly styled. Two findings fixed or explained:
- FIXED: the no-token /verify page (the post-signup landing) claimed "Email verified. Let's set up your workspace." before any verification. It now shows a new catalog key auth.verify.sent ("We sent you a verification link. Open it to continue."; Arabic needs native review; 801 keys). A test pins the no-token state.
- EXPLAINED: bare /reset and /mfa 404 by design; the real routes are /reset/[token] and /login/mfa. The seed script now captures /login/mfa; /reset/[token] needs a real reset token and is not screenshot-covered yet.
- Known gaps: the mfa mode shows only a title and subtitle (no code form yet); the resend-verification copy exists but is not wired; /reset/[token] not visually verified.

## 2026-12-08: trial limits and credit definition now served on the pricing page

- Implements the owner's 08:24 approval (recorded above): the pricing page free section now lists the approved free-trial limits (1 site, no card, no time limit; up to 50 pages per audit, about 4 audits per month; overall score and findings summary with the first five recommendations in detail; exports, alerts and history reserved for paid plans) and the bottom badge now carries the approved credit definition (1 credit = one page crawled and analyzed; keyword research query 1 credit; AI visibility check 5 credits; competitor report 10 credits). New keys pricing.freeLimits.* in all 10 locales (en and ar text, the rest null; Arabic flagged for native review, rows 741-746 in docs/reviews/arabic-review.csv). The old pricing.placeholder key is no longer served; it stays in the catalog (zero-delete) and is listed in docs/reviews/unused-i18n-keys-2026-12-08.md.
- Not in this slice: the /free-trial landing page limits block, visitor-country auto-detection, and paid-plan limits (not yet decided).

## 2026-12-08: free-trial landing page shows the approved limits

- The /free-trial landing page now carries the owner-approved free-trial limits (08:24 approval) in a "What the free trial includes" section after the honesty line: one site, no card, no time limit; up to 50 pages per audit, about 4 audits per month; overall score and findings summary with the first five recommendations in detail; exports, alerts and history reserved for paid plans. New keys trial.lp.limits.* in all 10 locales (en and ar text, the rest null; Arabic flagged for native review, rows 747-751 in docs/reviews/arabic-review.csv). TrialLandingView gained optional limitsTitle and limits props (rendered only when provided, so other uses are unchanged) with a muted plain list, axe-clean per the pattern test.
- Not in this slice: visitor-country auto-detection for pricing and paid-plan limits (not yet decided).

## 2026-12-08: sidebar lists every workspace destination

- The app sidebar (and mobile tab bar) now lists Today, Sites, Members, Credits and Settings, matching the workspace tab bar; geo and reports stay behind their flags. The three new top-level links land on redirect pages (same pattern as Today and Sites) that send the user to their first workspace's page, or to onboarding when there is no workspace. The redirect logic is shared in apps/web/lib/first-workspace.ts and the Today/Sites pages now use it too. This closes the "left sidebar lists only Today and Sites" known gap from the earlier entries.
- Icons: Lucide Users (members), Coins (credits), Settings (settings). Labels reuse existing catalog keys (members.title, nav.credits, nav.settings); no new keys.

## 2026-12-08: today checklist state has words for screen readers

- The setup checklist badges on Today were symbol-only (a check mark or a dash); screen readers got no word (known gap from the earlier Today entry). The symbol is now aria-hidden and each badge carries a visually hidden state word: new keys today.checklist.done and today.checklist.pending in all 10 locales (en and ar text, the rest null; Arabic flagged for native review, rows 752-753 in docs/reviews/arabic-review.csv). No visual change.

## 2026-12-08: /reset/[token] visually verified

- The seed screenshot run now covers the reset-password page: /reset/seed-token in en and ar, wide and narrow. The token is only checked when the form is submitted, so a seed token renders the real form; no database fixture is needed. This closes the "/reset/[token] not visually verified" gap from the auth pages check. The invalid-token state is still only covered by the auth-screen unit tests (it needs the API to answer, a mock-scenario shot would only exercise the mock).

## 2026-12-08: main CI red since Dec 7 - secret-scan scope fix, plus Actions billing block

- Finding A: every main-push run since Dec 7 ~09:29 UTC failed at the "Secret scan (PR commits, or full history on main)" step. On main the workflow runs scripts/secret-scan.mjs --all, which mapped to git log --all (every ref), and flagged two documented test fixtures that live only on UNMERGED branches (packages/jobs/src/job-overview.integration.test.ts non-leakage payload, Dec 6; packages/providers/src/smtp-tls.test.ts fake SMTP credential, Dec 5 - neither commit is an ancestor of main). PR runs never saw this because they scan only the PR range. Fixed in this branch: --all now scans the history reachable from HEAD, keeping full main history and dropping side-branch noise. When those branches eventually merge, their fixture lines need the documented secret-scan:allow marker.
- Finding B (separate, newer): since ~07:19 UTC today every run (main and PR) failed at runner startup in seconds. The owner's screenshot of run #470 shows the annotation: "The job was not started because recent account payments have failed or your spending limit needs to be increased." Billing-side, not code. Owner decision pending: update payment method and raise the Actions spending limit, or wait for the January 1 free-minutes reset. Merges that require CI pause until then; PR #193 (f033540f) is ready and held.

## 2026-12-08: credits page shows the approved "what credits buy" table

- The credits page placeholder ended: the owner approved the credit definition at 08:24 (recorded above), so the page now has a "What credits buy" section with the fixed table (one page crawled and analyzed, SEO/GEO/AEO together: 1 credit; keyword research query: 1 credit; AI visibility check: 5 credits; competitor report: 10 credits) next to the real ledger balance. New keys credits.buy.* in all 10 locales (en and ar text, the rest null; Arabic flagged for native review, rows 754-757 in docs/reviews/arabic-review.csv). Still open: the activity list and the cost preview (the ledger has no activity read yet).

## 2026-12-08: AR screenshot anomaly was a Chrome capture artifact, not a page bug

- The first Arabic credits captures (u17) looked broken (wide: sidebar missing; narrow: list lines clipped at the inline-start edge) and PR #193 was opened DO-NOT-MERGE while investigated. A CDP layout probe on the live seeded page showed documentElement.scrollWidth == clientWidth at 1280 and 420 in both directions, no element exceeding the viewport, and .ui-sidebar painted at the RTL inline-start. Re-capturing with Page.captureScreenshot captureBeyondViewport:false produced fully correct AR images (u18b set, committed on the credits branch). Conclusion: Chrome headless's captureBeyondViewport shifts RTL pages; the seed-screenshots script still uses captureBeyondViewport:true, so Arabic signed-in captures can show this artifact until the script is changed (follow-up, not yet decided).

## 2026-12-08: visitor country detection and price groups approved

- DECIDED (owner "موافق", Dec 8 10:53, WhatsApp reply to the 9:20 grouping proposal): the four price groups are us = USA, UK, Canada, Australia, New Zealand, Ireland; eu = all EU member states plus UAE, Qatar, Kuwait, Bahrain, Oman; sa = Saudi Arabia; eg = Egypt; every other country falls into the us group by default. Detection is automatic: the middleware reads the platform geo header (x-vercel-ip-country or cf-ipcountry) via lib/visitor-country.ts and forwards a normalized x-visitor-country request header; the pricing page marks the visitor's group column with a "Your country group" badge (new key pricing.yourGroup, 818 keys). Unknown or junk headers mean no badge. Not in this slice: annual discount, paid-plan limits, tax.

## 2026-12-08: pricing shows only the visitor's own group

- DECIDED (owner, Dec 8 ~11:43, unhappy with the multi-group table): each visitor sees ONLY their own country group's prices (Basic, Pro, Agency for the detected group). No multi-country comparison table, no group badge, no group name on the page. Unknown country falls back to the us group (the approved default). This supersedes the four-column pricing-table design (#172/#173) on the public pricing page. The pricing page now renders three plan cards priced with MONTHLY_USD[visitorGroup]; keys pricing.caption, pricing.groups.* and pricing.yourGroup are removed from all 10 locales (812 keys; arabic-review row 758 dropped). The home pricing section never showed prices, so it is unchanged. Unchanged: group membership, amounts, and detection from the sections above. Still open: annual discount, paid-plan limits, tax.

## 2026-12-08: buttons restyled to rounded rectangles, compact

- DECIDED (owner, Dec 8 ~11:47, with a reference screenshot): all buttons on the site move from full pills to rounded rectangles with a subtle corner radius, solid fills, compact height/padding and smaller text. Applied: new radius token --prism-radius-button (8px, packages/ui/tokens/prism.json); the shared Button (rounded-prism-pill -> rounded-prism-button; sizes now sm h-8 px-3, md h-9 px-4 text-sm, lg h-11 px-6); the app topbar controls (frame.css); the free-trial landing CTA (2.5rem block, 1.25rem inline padding) and goal chips (trial-landing.css); the workspace tabs; the locale switcher. Solid fills unchanged: primary stays the AA-safe violet with white text (owner decision 2026-12-07, gradient is decorative only). Out of scope on purpose: badges stay pills (labels, not buttons), the meter and chips in the legacy kit (packages/ui/components, not used by the app) untouched.

## 2026-12-08: MCP marketing page (honest "coming soon")

- DECIDED (owner, Dec 8 ~11:51 and 11:54): build MCP marketing pages in the Semrush MCP style, and MCP is a REAL planned integration ("mcp حقيقي"). The new public page /mcp (en+ar, in the sitemap) has: a hero with a "Coming soon" badge and a labelled example chat mock, a "What is Rasad MCP?" explainer, three numbered how-to cards (step 1 is live today; steps 2-3 describe the launch), three prompt-library cards with copy-to-clipboard buttons, and an AI-assistant compatibility grid (text names only, with a compatibility note - no logos). Copy is honest: nothing claims the integration is live, no connect button pretends to work, and the Semrush-style stats section is skipped because we have no real numbers. Open product decisions flagged to the owner: which assistants get setup guides at launch, the connection method, and which plan includes MCP (the feature-list proposal suggests Agency). New keys mcp.* + meta.mcp.* in all 10 locales (en and ar text, the rest null; Arabic flagged for native review, rows 759-803 in docs/reviews/arabic-review.csv; 857 keys).

## 2026-12-08: seed screenshots capture full pages without captureBeyondViewport

- Chrome headless's captureBeyondViewport:true shifts RTL pages (the u17 false alarm, recorded above). The seed script now measures the page's scroll height, resizes the viewport to it (clamped 800-16000) and captures the viewport only. Verified: re-run AR captures (u23) match the previous correct dimensions pixel-for-pixel in layout (today 420x1535 identical to u21; credits 420x800/1280x800 identical to every prior set), with the sidebar painted at the RTL inline-start. Arabic signed-in captures are reliable again.

## 2026-12-08: soft pastel page background site-wide

- DECIDED (owner, Dec 8 ~12:19, with a Semrush pricing-page screenshot as reference): the site background moves from plain white to a soft, light pastel wash. Applied: new decorative token --prism-gradient-page (160deg wash of the existing brand colors at 5-7% alpha, packages/ui/tokens/prism.json; token build now emits every gradient entry), a bg-prism-page utility (apps/web/app/tailwind.css), the public body and auth screens use it, and the app shell frame uses it with the main column made transparent so the wash shows through. Surfaces stay solid: cards, inputs, the sidebar, topbar and tabbar keep --prism-bg white, and the primary button stays the AA-safe violet. Gradient remains decorative only per the v4 spec; no text sits on a gradient. Owner review of the u24 screenshots (home/pricing/today, en+ar, wide+narrow) is required BEFORE merge.

## 2026-12-08: plan feature lists on the pricing cards

- DECIDED (owner, Dec 8 ~12:09 and ~12:54, approving the researched v2 lists): each paid plan card on /pricing now lists its features Semrush-style, with a check for included and a cross for excluded rows, and the cards are more prominent (larger plan name and price). Basic $29: 5 sites, 1,000 credits/mo, 100 pages per crawl, keyword tracking, exports, alerts, 3-month history, 1 seat; no AI visibility, competitor reports, API+MCP or white-label. Pro $79: 15 sites, 5,000 credits, 250 pages, 12-month history, 3 seats, AI visibility, competitor reports, API+MCP; no white-label. Agency $199: 40 sites, 20,000 credits, 1,000 pages, unlimited history, 10 seats, AI visibility, competitor reports, API+MCP, white-label scheduled PDF reports. No credit rollover on any plan (owner decision Dec 8 ~13:22: a policy, but NOT shown as a crossed row on the cards). Presentation only: no billing or enforcement exists yet. The lists are data (apps/web/lib/pricing.ts PLAN_FEATURES); copy is 17 new pricing.features.* keys in all 10 locales (en and ar text, the rest null; Arabic flagged for native review, rows 804-820 in docs/reviews/arabic-review.csv; 874 keys). Owner review of the u25 screenshots is required BEFORE merge.

## 2026-12-08 credits debit (behind the crawl switch)

- Audit runs now reserve the page cap, charge analyzed pages of a completed run and release the rest. Failed and canceled runs are free. Short balance fails the run before any fetch. See docs/security-reviews/credits-debit.md.
- grantMonthlyCredits added (config allowances, idempotent per period), not wired to payments.
- Open: month-end expiry (no rollover) needs a new ledger kind, because negative adjustments are forbidden. Owner/ADR decision.

## 2026-12-08 local end-to-end audit proof

- scripts/e2e-audit-proof.ts: throwaway Postgres, built web app, real worker with the crawl on only through the test hook (shipped constant still false), fixture site through an injected fetcher (no network). Result: start button, queued job, completed run, 6 pages checked, 21 findings, 100 credits granted, 96 left (4 analyzed pages charged; the 404 and the off-site redirect were free). Not a real-network run.

## 2026-12-08 citation-linked recommendations (design + pure module)

- Owner approval Dec 8 17:27. docs/architecture/citation-recommendations.md plus packages/core/src/citation-gaps.ts (tested). Takes citation observations as input, so it works on fixtures now and stored provider answers later. No provider call, no storage, no UI wired. Shows no data when there is none; never guesses a page for a prompt.
- Open: storage table and provider calls need an owner decision (accounts, spend).

## 2026-12-08 audit results show "credits used"

- Owner approval Dec 8 17:27 (item 2). The results page of a completed run shows "Credits used" next to "Pages checked". The number is read from the ledger commit entry of that run (key audit-run:<id>:commit, `actual`), so it is the number billing charged: analyzed pages only (checked 6, used 4 in the seed example). When no commit entry exists (a run from before credits were charged) the line is hidden, not shown as 0. New key audit.page.creditsUsed (en, ar; others null; Arabic row 821 in docs/reviews/arabic-review.csv, needs native review). Screenshots: docs/reviews/screenshots/credits-used-audit-done-{en,ar}-{wide,narrow}.png (seeded fake data).

## 2026-12-08 month-end credit expiry (no rollover)

- Owner approval Dec 8 17:27 (item 3). Migration 0027 adds ledger kind `period_expiry` (negative, no reservation, reason required). Ledger.expirePeriod and expireMonthlyCredits (capped by balance and plan allowance, idempotent per period, audit row). Append-only unchanged. Not wired to a scheduler or payments. Open: allowance-first assumption, ADR-005 follow-up note. See docs/security-reviews/credits-debit.md.

## 2026-12-08 AI check price 10 credits and tracking pricing copy

- Owner approval Dec 8 20:04 and 20:07. Copy only (en and ar): the AI visibility check line now says 3 runs, 10 credits (15 on premium engines); new line for scheduled tracking (5 credits per prompt, engine and weekly run, 8 on premium engines); the pricing page shows the plan tracking limits (Pro 30 prompts and 3 engines, Agency 150 prompts and 5 engines, not in Basic). New keys credits.buy.track and pricing.trackingLimits (others null). Arabic rows 827-828 for native review; rows 746 and 756 were updated in place (previous text replaced).
- Config table and the UNVERIFIED margin check: docs/architecture/ai-visibility-credit-config.md. Enforcement comes with the AI-visibility build, not here. The old "5 credits" line in the entry above (credit definition) is superseded for the AI check.

## 2026-12-08 expiry changed to a bucket model

- DECIDED (owner, Dec 8 19:58): purchased/extra credits are never zeroed at month end. Expiry now removes only the unused part of the monthly allowance (usage draws from the allowance first); the amount is derived from the ledger (grant of the period minus spending in its window), capped by the balance. Replaces the earlier min(balance, allowance) assumption. Ledger.expirePeriod no longer takes maxAmount; expireMonthlyCredits no longer takes plan or allowances. ADR-005 got a dated amendment for the new kind. Still not wired to a scheduler.

## 2026-12-09 Arabic review approval and AI visibility provider-layer design

- Owner approval Dec 9 09:05 (WhatsApp, relayed by the main agent): he approved the Arabic translation for the pending review rows 822-939 ("اعتمد الترجمه العربيه"). Recorded in docs/reviews/arabic-review.csv: verdict `ok` and a note with the date on rows 822-939 (118 lines replaced, the empty verdict and notes cells filled; nothing else touched). Rows 1-821 are not covered by this approval and stay unreviewed, so `ARABIC_NEEDS_NATIVE_REVIEW` stays true.
- Owner yes Dec 9 09:05 to start the AI visibility provider-layer design: docs/adr/ADR-016-ai-visibility-provider-layer.md (Proposed). Design only: no code, no migration, no key, no real call. OpenAI is one answer-engine provider through the existing registry, official API only. Open questions for the owner are listed in the ADR.

## 2026-12-09 AI engine comparison (docs only)

- Owner asked (Dec 9 09:32, relayed) which other engines have an official API with sources and what "premium" means. New doc docs/architecture/ai-engine-comparison-2026-12-09.md: OpenAI, Google Gemini, Anthropic and Perplexity compared from public docs (search price, sources returned, search cap, data default), cost per sample, a numeric premium definition (standard up to $0.020 per sample, premium up to $0.035, above that not sold at 10/15 and 5/8), and the margin on Pro and Agency. All costs are UNVERIFIED until real usage is measured. ADR-016 got a dated addendum (Q1, Q3, Q4 proposals). No code, no key, no call.
- Owner decisions Dec 9 09:34 (relayed): Q1 decided (one sample per prompt per engine per week); Q3 decided (zero-retention deferred as a pre-launch condition); Q4 decided: the customer UI shows no engine label and no "may differ from the ChatGPT app" note. ADR-016 section 7 and its addendum updated; internal records keep the provider and model.

## 2026-12-09 AI visibility slice 1 (types and fake engine, no network)

- Owner approval Dec 9 09:47 (relayed): the premium-engine definition (standard up to $0.020 per sample, premium up to $0.035, above that not sold at 10/15 and 5/8) and the start of build slice 1. Recorded in ADR-016. New packages/providers/src/answer-engine/: AnswerEngineProvider and sample types, classifyCostPerSample, the credit table (Check 10/15 with 3 samples, tracked run 5/8 with 1 sample), isAiVisibilityLiveEnabled (false unless the exact string true), FakeAnswerEngine (scripted answers, counts searches and flags a sample above the one-search cap). A test fails if these files use fetch, an http client, an AI vendor host or process.env. No real engine, no key, no call, no migration, no UI. Vendor rates are not in code (they change; the comparison doc numbers are UNVERIFIED).

## 2026-12-09 AI visibility slice 2 (mention detection, pure code)

- Owner go Dec 9 09:58 (relayed). New packages/core/src/ai-mentions.ts (+ test): detectMentions(target, sample) and summarizeMentions(requested, results). Plain code, no LLM, no network. Brand name matched in the answer text on word boundaries after folding case, Arabic diacritics, tatweel, alef and ya variants and digits; Arabic names also match with one attached prefix (و ف ب ل ك) and "ال". Domain matched in text and in cited or consulted URLs (subdomains count, look-alike hosts do not). A consulted-only URL is "listed", not "mentioned". Summary is N of requested over returned samples: a missing sample gives state partial and nothing returned gives no_data, never zero mentions. Not exported from the core index and not wired to any run or UI yet. UNVERIFIED: precision on real answers (the Arabic prefix rule can also match a longer word that starts with one of those letters plus the name); the Arabic name list per site is not defined yet.

## 2026-12-09 AI visibility slice 3 (OpenAI client, inert, fixtures only)

- Owner go Dec 9 10:18 (relayed). New packages/providers/src/answer-engine/openai-engine.ts (+ fixture tests): OpenAiAnswerEngine behind the provider layer. INERT: no network code (every request goes through an injected transport, the real one is written only when the owner supplies a key), no host name in code (baseUrl is a required option), no environment access (key and AI_VISIBILITY_LIVE_ENABLED are passed in as functions). Without a key or with the switch off, exec throws the new error code NOT_CONFIGURED before the transport is touched; health reports it. The existing no-network test still guards the folder and passes. Request: Responses API with the web_search tool (low search context, user_location when a country is given), include web_search_call.action.sources, max_output_tokens cap, store false, prompt unchanged. Response mapping: text, url_citation annotations, consulted sources, search count (search actions only; more than one sets overSearchCap), tokens, model. One call per sample, so one failed sample does not void the others. Errors carry code and id only (401/403 AUTH_REVOKED, 429 RATE_LIMITED, other failures UPSTREAM_ERROR). Registry gates still apply: free mode or a zero budget sends nothing. Added NOT_CONFIGURED to the provider error codes. UNVERIFIED until a real response exists: the request path, the field names of usage and sources, store false on web search calls. Display note from OpenAI's web search guide: an interface that shows web results must show inline citations as prominent clickable links; to check against the owner's no-label decision before any customer UI.

## 2026-12-09 12:15: ADR-016 slice 4 (quota counters and manual-check credit path)

- Owner approved the hybrid model (12:10): scheduled AI tracking is a plan quota (Pro 30 prompts x 3 engines, Agency 150 x 5, Basic none), no credit debit. Credits stay for manual checks, reports, audits and top-ups.
- Added: `packages/config/ai-quota.*` (plan limits, config only), migration 0028 `ai_tracking_runs` (append-only, RLS), `packages/credits/src/ai-quota.ts` (`AiQuota.claim`, `void`, `usage`, `weekOf`), `ai-check.ts` (`runManualCheck`, reserve, commit or release, no repeat engine call on replay).
- Research and design: `docs/architecture/ai-quota-metering-research-and-design-2026-12-09.md`.
- Not done: no scheduler, no real engine, no key, no UI, no pricing page copy. `AI_VISIBILITY_LIVE_ENABLED` stays false.
- UNVERIFIED: partial-charge rule (proportional, rounded up) and period by the Monday of the ISO week are my choices, not owner decisions. Daily cap on manual checks not decided.

## 2026-12-09 usage view (UI, HELD for owner approval)

- Credits page now shows: usable balance split into this month's plan credits and bought credits (kept, never zeroed), plan allowance used vs left with reset date, credits by action with returned credits, scheduled AI tracking quota (questions and AI tools used vs limit, reset date), and per-item history including refunds. Plain AR/EN, no engine name.
- Added: `packages/credits/src/usage.ts` (`readUsage`), `apps/web/components/usage-view.tsx`, `getUsage` in `apps/web/lib/credits-service.ts`, `usage` block in `credits.json` (en, ar; other 8 null), 40 rows in `docs/reviews/arabic-review.csv` (ids 940-979, not yet reviewed).
- Changed existing lines: `credits.buy.track` text in en and ar (hybrid model, tracking uses no credits); old balance block and two imports on the credits page.
- UNVERIFIED: the plan is inferred from this month's monthly grant amount against `CREDITS_MONTHLY_<PLAN>` until billing exists. Action type comes from the reservation key prefix.
- Screenshots: `docs/reviews/screenshots/usage-credits-{en,ar}-{wide,narrow}.png` (seeded fake data; seed script extended).

## 2026-12-09 12:35: profit guard

- Owner approved the 3 slice-4 choices (12:26) and required that every plan and action stays profitable. Added `profit-guard.ts`, its config and test, and `docs/architecture/profit-guard-2026-12-09.md`.
- Weak cells (UNVERIFIED cost inputs, before payment fees): Agency premium check 29.6%, Agency plan worst case 2.0% (standard) and -8% (premium). Listed as owner-pending so CI stays green. Proposed fix: cap Agency checks at 600 a month.
- Not assessed: page, keyword and competitor-report actions, purchased packs, payment fees.

## 2026-12-09 Agency check cap and monthly counter (backend)

- Owner (12:53) delegated the Agency cap: 400 AI checks a month. Config `checks` in `packages/config/ai-quota.defaults.json`, `AiQuota.checkUsage`, optional `cap` on `runManualCheck` (refuses with `monthly_check_limit` before any credit or engine call; a replayed check is not refused). Profit guard config and tests updated: Agency plan worst case 50.3% standard, 41.2% premium. Agency premium check alone (29.6%) is the one cell still under 30%, owner-pending.
- Changed existing lines: ai-quota defaults json (reformatted), config test expectations, profit-guard test expectations, guard config note.
- Not done: customer message near the limit and the cap on the usage page (UI, held with screenshots). No caller of `runManualCheck` exists yet, so nothing enforces the cap until the engine route is wired. `AI_VISIBILITY_LIVE_ENABLED` stays false.

## 2026-12-09 usage page: monthly AI check limit (UI, HELD for owner approval)

- The credits page shows "AI visibility checks": checks this month of the plan cap (Agency 400), reset date, a message near the limit (80% or more, with checks remaining) and at the limit (when more can run, credits not affected). Hidden when the plan has no cap. Plain AR/EN, no engine name.
- Added: `checks` in `getUsage`, `checks` prop on `UsageView`, `credits.usage.checks.*` (en, ar; other 8 null), csv rows 980-984 (awaiting owner review). Seed script: Agency workspaces near and full, optional SHOT_CLIP_TO.
- Changed existing lines: the credits page `UsageView` call, i18n catalog-count test (1031 to 1036), csv row 945 (stale `{left}` placeholder in the Arabic column now `{remaining}`, matches the catalog).
- Screenshots: `docs/reviews/screenshots/usagecap-cap-{near,full}-{en,ar}-{wide,narrow}.png` (seeded fake data, cropped just below the checks card).
- UNVERIFIED: the plan is still inferred from the monthly grant. The cap is enforced in `runManualCheck`, which no route calls yet.

## 2026-12-09 premium AI check is 16 credits

- Owner (13:10) approved 15 to 16. Changed `AI_CREDIT_PRICES` (`pricing.ts`), the credits page and pricing page copy (en, ar), their tests, the credit config doc and the profit guard; ADR-016 addendum. Agency premium check 34.0%, owner-pending list now empty. Csv rows 985-986 record the changed strings (number only). Screenshots: `docs/reviews/screenshots/before16-*` and `after16-*` (credits and pricing, EN/AR, wide/narrow).
- Old docs that say 15 are history and were left as they were.

## 2026-12-09 pricing copy: tracking uses no credits (HELD for owner approval)

- Owner (15:11) asked to fix the stale line. `pricing.limits` (en, ar) no longer says scheduled tracking costs 5 credits per prompt (8 premium); it says tracking is included in the plan and uses no credits. Checked pricing, home, credits and usage pages and the message catalog: no other copy says tracking costs credits (`credits.buy.track` and `pricing.trackingLimits` were already right).
- Csv row 987 (awaiting owner review). Screenshots: `docs/reviews/screenshots/trackcopy-*` (pricing, EN/AR, wide/narrow).

- Slice 5 backend (owner GO 15:31): inert manual AI check service and server action, migration 0029 `ai_check_results` (append-only, RLS), mention and source-link helpers, tests (unit and database). Live switch stays false, no key, no real call. UI is a separate held change. UNVERIFIED: plan inferred from the monthly grant, unknown plan means no cap, rate limit 20 per hour. Arabic review csv: all rows approved by the owner (15:31 rows 940-987, 15:35 the rest); row 746 left unmarked because row 987 replaces its text. See ADR-016 addendum 15:35.

- Slice 5 UI (HELD for owner approval, no merge): page `/w/[ws]/ai-check` (tab "AI visibility", reuses `nav.geo`), form (question, brand or domain, "Check now", credits per check read from `AI_CREDIT_PRICES`), recent stored checks (mentions, credits used, source links, partial note), error and notice messages. Switch false: the page says checks are not live and the form is disabled, nothing runs. Admin or owner sees the form, every member sees results. New namespace `aicheck` (en, ar; 8 other locales null). Csv rows 988-1014 (awaiting owner review). Screenshots: `docs/reviews/screenshots/aicheck-*` and `aicheck-limit-*` (EN/AR, wide/narrow). The enabled form is only covered by unit test (switch stays false). Seed script gains two stored checks and the two shots (additions only).

- Sidebar entry for the AI check (HELD for owner approval): "AI visibility" (existing `nav.geo` string) added to the left sidebar and phone tab bar, between Members and Credits, linking `/[locale]/ai-check` which redirects to the first workspace's AI check page (same pattern as Credits). The other five destinations were already in the sidebar. Six items did not fit the phone tab bar, so the tab items now share the width equally (`packages/ui/patterns/frame.css`, appended rules). Screenshots: `docs/reviews/screenshots/sidebar-aicheck-*` (EN/AR, wide/narrow). No new strings.

- Stored plan (owner pick C, backend only): migration 0030 `workspaces.plan` (basic, pro, agency; default basic), `readWorkspacePlan` and `setWorkspacePlan` (owner role, audit row) in `@seo-geo/credits`, usage view and AI check read it, `app_user` can no longer write the plan column. Plan guess from the grant is gone from the code paths (`planFromGrant` kept, unused). Every workspace is `basic` until something sets a plan, so AI checks answer not_in_plan. See ADR-016 addendum 18:50.

## 2026-12-09 22:05: ADR-016 slice A (safe live wiring, still off)

Owner "نفذ" (relayed 21:58). Default engine factory with the guarded official-API engine, env config with no defaults, hard monthly cap and kill switch checked before every call, per-call cost log (migration 0031 `engine_call_log`), measured-vs-assumed cost comparison, and the operator command `pnpm workspace:set-plan`. Tests use a local fake server only. `AI_VISIBILITY_LIVE_ENABLED` is false, no key, no real call. Open: the key reaches the app as a deploy secret (the app cannot read the vault); real request shape UNVERIFIED; the scheduled tracking runner and the prompts UI (slice B) wait for the owner's word. Details: ADR-016 addendum 22:05.

## 2026-12-09 22:25: ADR-016 slice B part 1 (prompts and weekly tracking run, backend)

Owner GO (relayed 22:21). Migration 0032 `ai_prompts` and `ai_tracking_results`, `AiTracking` service (prompt limits by plan, weekly run on injected fake engines, claim and void through the quota log, history). Not scheduled and not in any UI. Flag false, no key, no real call. Next: part 2 the weekly job (pg-boss queue and cron from config), part 3 the prompts UI (held for owner approval with EN/AR screenshots). Details: ADR-016 addendum 22:25.

## 2026-12-09 22:35: ADR-016 slice B part 2 (weekly tracking job)

Queue `ai.tracking-weekly`, `runTrackingPass`, migration 0033 (`ai_tracking_workspaces`, owner select policy on `ai_prompts`), worker settings `AI_TRACKING_CRON` and `AI_TRACKING_LIMIT` (dormant unless both set). Shipped engine list is empty, so nothing runs while the flag is false. Fake engines only in tests. Next: part 3, the prompts UI (held for owner approval). Details: ADR-016 addendum 22:35.

## 2026-12-09 22:55: ADR-016 slice B part 3 (tracked prompts page, HELD for owner approval)

New page `/w/[ws]/ai-prompts` ("Tracked prompts"): usage line (used of plan limit), add form (owner or admin), list with pause and resume, and a weekly history per prompt ("Week N: mentioned in X of Y answers"). No engine name. Basic plan sees "not part of your current plan" and no form. A tab next to AI visibility (the left sidebar has no entry yet). Nothing runs from the page. 28 new keys (`aiprompts.*`, en and ar, other 8 locales null), csv rows 1015 to 1042 awaiting owner review of the Arabic. Screenshots EN and AR, wide and narrow, in `docs/reviews/screenshots/aiprompts-*.png`. Do not merge until the owner approves.

## 2026-12-09 23:28: Tracked prompts entry in the sidebar (HELD for owner approval)

Owner "موافق" (relayed 23:18): add Tracked prompts to the left sidebar and the phone tab bar, same pattern as the AI visibility entry (#228). New destination `/ai-prompts` (redirects to the first workspace's page), list-check icon, existing approved string `aiprompts.nav`. Seven destinations still fit the phone tab bar. No new strings. Screenshots EN and AR, wide and narrow: `docs/reviews/screenshots/sidebar-aiprompts-*.png`. Do not merge until the owner approves.

## 2026-12-10 00:05: Deploy readiness package (in-repo only, nothing deployed)

Owner GO (relayed 23:58). Added: `apps/web/vercel.json` (weekly cron, Monday 03:00 UTC), `GET /api/cron/jobs` (closed unless `CRON_SECRET` is 24+ characters and sent as a bearer token; queues the expiry job and, only when `AI_TRACKING_LIMIT` is set, the weekly tracking job; drains the pg-boss queues in batches and stops starting batches at 240 s of a 300 s limit), `drainQueues` and `enqueueOncePerWindow` in `packages/jobs/src/drain.ts`, `scripts/ops/neon-setup.sql` (roles, extensions, grants, no passwords) and `docs/runbooks/vercel-neon-deploy.md` (numbered runbook, placeholders only). The tracking engine list stays empty, audit crawling stays off, no flag changes. UNVERIFIED: never run on Vercel or Neon; the drain against the real queue is covered by unit tests with a fake queue only.

## 2026-12-10 00:15: English legal drafts (DRAFT, not wired, not approved)

Owner GO (relayed 23:58, legal drafts item). The Arabic drafts already exist (owner draft Dec 7, shown with a draft banner by the site). Added English renderings of the same Arabic subset as `docs/legal/drafts/terms-en-DRAFT.md` and `privacy-en-DRAFT.md`, plus `docs/legal/drafts/README.md`. No clause or claim added; sections that still need owner facts keep a `[TO FILL BEFORE PUBLICATION]` line. Docs only: no UI change, no new strings, no CSV rows needed, `LEGAL_PAGES_APPROVED` stays false. No native or legal review.

## 2026-12-10 overnight batch (owner full autonomy, relayed 00:08)

The owner gave full autonomy over the 11 remaining items (00:08). Everything below is backend or docs: no UI, no flags, no deploys, no real calls. Each entry names its PR and merge commit.

- GEO recommendations engine (item 3, PR #237, `b6a4e76`): rule-based recommendations from stored audit and AI check data, no engine names and no invented stats in the output.
- Weekly report email template (item 5, PR #238, `ebab193`): EN and AR template on fake data; Arabic strings in the review csv, approved by the owner 06:20 (WhatsApp, relayed by main).
- Resend-verification logic (item 11, PR #239, `c9257c1`): throttled resend of the verification email, no user enumeration.
- Invite-accept route (item 8, PR #240, `d5dca96`): accepting a workspace invite binds the invited user, single-use token.
- Security hardening and review (item 6, PR #241, `8b5e857`): negative tests plus `docs/security-reviews/overnight-2026-12-10.md`.
- Tracking engine adapter config (item 4, PR #242, `bffdc65`): engine list per plan as a TypeScript const (`packages/providers/src/answer-engine/engine-plans.ts`): Pro = OpenAI, Gemini, Perplexity; Agency adds Claude and Google AI Overviews; Basic none. Resolver off by default, cron passes no factories, nothing runs.
- Arabic csv rows 1043-1054 set to ok (PR #243, `64d54dd`) after the owner's approval "اعتمد الترجمه العربيه" (WhatsApp, relayed 06:20).
- MFA TOTP (item 7, PRs #244 `7fd243e`, #245 `db63dc1`): `totp.ts`, `mfa.ts` (MfaService, enrollment, verify with replay counter, recovery codes, lockout), migration 0034 `user_mfa` and `mfa_recovery_codes` with definer functions, PgMfaStore.
- MFA at login (item 7 wiring, PR #249, `bd92626`): a gate on password login. Wired in and MFA on, a correct password returns a single-use 5-minute pending token and `completeMfaLogin` trades it plus a code for the session. Default is a no-op: no gate, login unchanged. No HTTP or UI wiring (screens are held UI).
- Keyword rank tracking (item 10, PRs #246 `352557e`, #247 `4d0aaa6`): `packages/core/src/rank-tracking.ts` (position math, weekly summaries), migration 0035 `tracked_keywords` and `keyword_ranks` (RLS, append-only ranks, soft-off keywords), KeywordTracking service with an injected checker (fake data, no provider, not scheduled). UNVERIFIED: per-plan keyword limits (basic 0, pro 50, agency 250) are guesses for the owner to set.
- Credit-priced reports (item 9, PR #248, `1e0a765`): migration 0036 `reports` (append-only, client id as idempotency key), Reports service: reserve price in the Ledger, injected generator runs once, store and commit; failure releases in full and stores nothing; retry after failure reserves fresh. Fake data only. UNVERIFIED: per-kind prices (site 10, competitor 25) are guesses for the owner to set.
- Arabic legal drafts (item 2 AR gap, PR #250, `080ed7a`): `docs/legal/drafts/terms-ar-DRAFT.md` and `privacy-ar-DRAFT.md`, a faithful consolidation of the owner's own 2026-12-07 Arabic subset; empty sections keep a `[يُستكمل قبل النشر]` marker. DRAFT, `LEGAL_PAGES_APPROVED` stays false, csv rows 1054-1055 pending owner review.

Flags unchanged: `AUDIT_CRAWL_ENABLED` and `AI_VISIBILITY_LIVE_ENABLED` stay false. Nothing deployed, no accounts, no payments, no real email, no real API calls or keys.

## 2026-12-10 07:44: owner "اعتمد" on the recommended values (DECIDED)

Owner (WhatsApp wamid.HBgMOTY2NTY3NzY0Njk0FQIAEhgUM0I3OTYyRkJDNjdFNzQ4OUJGMTQA) adopted the recommended values. DECIDED: keyword limits per plan basic 0, pro 50, agency 250 (`DEFAULT_KEYWORD_LIMITS`); report credit prices site 10, competitor 25 (`DEFAULT_REPORT_PRICES`). The UNVERIFIED marks on these four values are removed. `LEGAL_PAGES_APPROVED` stays false (Saudi lawyer review pending). Backup key holder: the owner. Email sender and domain: pending, the owner prepares them. The four held UI items (tracked prompts page and sidebar entry, AI check page, usage view, pricing copy) were already in main.

## 2026-12-10 08:08: z-series values approved (DECIDED)

Owner "موافق" (wamid.HBgMOTY2NTY3NzY0Njk0FQIAEhgUM0JBQTNENkEyQ0YyOTcwOTcxNDcA) on the full 15-value list, including builder picks (plan page limits 100/500/1000, 90-day verified-site re-check, agency domain verification, ar+en launch locales, no score at launch, S3-compatible backup storage, severity labels, in-app plus email notices). Record: `docs/product/owner-decisions-2026-12-10-z-series.md`. PENDING: the owner's email and domain, the Saudi lawyer review (`LEGAL_PAGES_APPROVED` stays false), the Google setup. MFA slice 1 merged (PR #254, `ff158eb`): pending-login store 0037, `POST /api/auth/mfa-verify`, behind the login gate; no screens and no enrollment endpoints yet, so login is unchanged for everyone.

## 2026-12-10 09:39: preview deploy live; M5 keyword data source DECIDED

- M5 keyword data source DECIDED by the owner (08:09, delegated and relayed by Main): DataForSEO Keywords Data Google Ads (Standard default, Live for interactive single lookups) + Labs Google Bulk Keyword Difficulty; Google Trends free fallback; Semrush/KE/Serpstat rejected; scraping prohibited. Full constraint list: `docs/product/owner-decisions-2026-12-10-m5-keyword-data.md`. The M5 keyword spec is unblocked.
- MFA slice 3 screens merged (PR #257, `6aa2de0`): challenge form in auth-screen, `/login/mfa` redirect, settings security section (QR enroll, recovery codes shown once, regenerate, disable), seed-screenshot coverage verified visually EN+AR wide+narrow. PR #256 (`1e7fbe6`) had landed the session-gated enrollment/disable handlers earlier.
- Preview-enable merged (PR #258, `bbb7f1b`): `EMAIL_PROVIDER=file` allowed only when `VERCEL_ENV=preview` (production stays smtp-only), plus `pnpm user:create-verified <email> <password> [name]` (option (b), approved by Main 08:24).
- Vercel preview is LIVE at https://rasad-sa.vercel.app on the owner's own Vercel + Neon accounts (both secrets arrived via vault, deploy approved by Main 08:44). Neon: project frosty-credit-10625236 (PG 18, Frankfurt), migrations + pg-boss queues installed. Verified: /ar, /en, /ar/login, /api/readyz all 200; cron 401 without token. Owner login created (verified user); password delivered to the owner through a vault copy link. Not workable on preview by design: real email, AI engine, crawl, public signup. The accidental first PRODUCTION deployment (CLI 68 defaults `vercel deploy` to production) refuses to boot without SMTP, which is the gate working as designed; production envs come from the owner later.
- Two deploy bugs found and fixed in main: i18n message catalogs missing from the serverless bundle (PR #260 `8bc4bdd`, outputFileTracingRoot + includes) and the include path resolution (PR #261 `4ab1c47b`, globs resolve from `apps/web`). Verified: the [locale] page trace went 0 -> 370 catalog files.
- Runbook findings folded into `docs/runbooks/vercel-neon-deploy.md`: CLI 68 needs `--environment preview`; the Neon direct host is the pooler host minus `-pooler` (the connection_uri API returns the pooler either way, and the pooler rejects the `options=-c role=app_owner` startup param with 08P01); the Neon admin needs `grant app_owner to neondb_owner` for the first migration run.
- Flake watch: `apps/worker` audit-worker credit assertion failed once in CI (96 vs 98, timing), passed on re-run and locally. Count 1.

### Previous handoff, 2026-12-18

Source baseline: `main` `87d2f0f16dff32033facc65186811ffc3bbeb428`. This is the reviewed code state, not an environment or release report.

| Area                      | Built                                                                                                                         | Still open                                                                                                                                 |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Admin Workspaces          | Verified staff can read name, slug and role for their own existing memberships only.                                          | Fleet view, privileged controls, and visual sign-off.                                                                                      |
| Admin Jobs                | Existing aggregate-count page reads with the same verified staff session checked by the page. The database also checks staff. | Fine-grained roles, retry/cancel and visual sign-off.                                                                                      |
| Admin Flags               | Tested offline read policy for five allowlisted code defaults.                                                                | Heading-only page. Trusted role lookup and staff MFA gate first; no deployed status, editor or targeting.                                  |
| Admin Users / Audit       | Users shell with an unwired action control; Audit heading only. Staff membership changes have database audit rows.            | Account actions, cross-customer access and an audit explorer.                                                                              |
| First verified-site audit | The code and synthetic checks cover the narrow ownership-to-audit path; the crawler is still off in source.                   | Hosting, private rehearsal, owned-target run and release are separate gates. See [first-audit evidence](runbooks/first-audit-evidence.md). |
| Arabic review             | Batch of 190 approved entries recorded; catalog still opts into native review.                                                | Three new Workspaces entries await review; batch approval is not a visual or line-by-line sign-off.                                        |

Next: continue implementation in dependency order. Do not mount new privileged admin reads before the trusted role/MFA boundary, start hosting/rehearsal from a code-only approval, or treat a synthetic result as release evidence. See the [staff access runbook](runbooks/staff-access.md).
