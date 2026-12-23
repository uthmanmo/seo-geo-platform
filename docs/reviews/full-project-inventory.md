# Full project inventory (Rasad, seo-geo-platform)

> Historical snapshot. For the current code baseline and remaining work orders, use the [December 23 implementation inventory](implementation-inventory-2026-12-23.md). The counts and build status below are not current.

> **Update 2026-12-06 (main cbe42f7).** Reference commit moved from `ec9a90d`. Changes since: migrations now 0000 to 0025 (G1 staff gate 0019, job overview 0024, retention marks 0025); `/admin/jobs` reads through `sv_job_overview` in production (G1); audit-run retention is mark-only, no deletes (G2, ADR-011); crawler pacing and retries built (Crawl-delay cap, backoff, rate halving); public page metadata and noindex for app and auth pages (X17). Login limiter in memory: TO VERIFY whether still true. Counts below are from 2026-12-05 and were not refreshed. See docs/STATE.md for the dated sections.

Written 2026-12-05 from the repository at main commit `ec9a90d` (after PR #120), by reading the files, the migrations, the CI file and the GitHub PR records. Nothing here comes from memory. Counts were made by script on that commit. Where a fact was not checked it is marked **UNVERIFIED**. "Test cases" are counted by searching for `it(`/`test(` calls, so they are close, not exact (the exact pass counts run on this commit are given where known).

Purpose: a base for planning a full revision of the project files. Read section 1 first, then sections 12 to 14 (built vs stubbed vs missing, owner decisions, gaps).

## 1. One-page summary

- A pnpm and turbo monorepo: 2 apps (`web`, `worker`) and 10 packages. 1,207 tracked files. About 16,400 lines of TypeScript source (not counting tests) and about 14,000 lines of tests.
- Web app: 28 page files, 3 API route files, 7 named auth actions behind one route. Arabic first, right to left, English second. Two locales are enabled (`ar`, `en`); ten catalog folders exist.
- Database: PostgreSQL 18 with 19 migrations (0000 to 0018), 24 tables of our own (found by `create table` in the migrations) plus the pg-boss queue schema. Row level security is on, and forced, for 18 tenant or user tables. Forward-only migrations.
- Search-visibility audit engine: built and tested, **OFF** (`AUDIT_CRAWL_ENABLED = false`). It has never contacted a real site. 46 coded finding types plus 3 fallback texts. Facts and provisional labels only: no score, no LLM call.
- Not built: billing or payments, terms and privacy pages, real MFA, Google sign-in flow, real email sending, monitoring, account deletion, a way to start an audit from the UI, any real GEO measurement (AI answers), reports, a pricing page.
- Nothing runs in production. No host, no domain, no real email account.
- PRs #70 to #120: 51 PRs, 49 merged, 2 closed unmerged (#87 and #116, each replaced by a newer PR). +16,770 / -909 lines across merged PRs, with zero file deletions in the work of this session (see section 11).

## 2. Repository layout

| Path                                 | What it holds                                                                                                           |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `apps/web`                           | Next.js 16.4.6 app (pages, API routes, components, lib)                                                                 |
| `apps/worker`                        | pg-boss worker process (queue runner)                                                                                   |
| `packages/auth`                      | First-party sign-up, sign-in, sessions, tokens, throttle, OAuth slot                                                    |
| `packages/config`                    | JSON defaults for ledger, triggers, trial (config, not code)                                                            |
| `packages/core`                      | Env validation, audit engine (pure functions), crypto, safe fetch, flags, logging, secret scan                          |
| `packages/credits`                   | Credit ledger service (reserve, commit, release, expire)                                                                |
| `packages/db`                        | Drizzle schema, 19 SQL migrations, dev and test databases, tenant sites service, audit sink, restore drill              |
| `packages/i18n`                      | Message catalogs (10 folders), translate helpers, plurals, Arabic normalization, locale negotiation                     |
| `packages/jobs`                      | pg-boss queue definitions, install CLI, audit job handler, job overview                                                 |
| `packages/providers`                 | Email provider interface (file, SMTP), email templates (ar, en), search-data provider abstraction (no vendor code)      |
| `packages/tenancy`                   | Workspaces, roles, invites, tenant context                                                                              |
| `packages/ui`                        | Design tokens, components, patterns, motion                                                                             |
| `scripts/`                           | Secret scan, lint scripts, e2e scripts (http, docker, pooler), email preview and test send, backup and restore (`ops/`) |
| `docs/`                              | Specs, ADRs, runbooks, security reviews, design, product, reviews (about 8,500 lines of markdown)                       |
| `.github/`                           | One CI workflow (`ci.yml`) and Dependabot config                                                                        |
| `Dockerfile`, `docker-entrypoint.sh` | One host-agnostic image with three commands (`web`, `worker`, `release`)                                                |

## 3. Packages and apps: purpose and size

Counted on `ec9a90d`. "Files" is source, test, config and catalog files (ts, tsx, mjs, js, css, sql, json) excluding build output and `node_modules`. Source lines exclude test files. Test cases are approximate.

| Package or app       | Purpose                                         | Files | Source lines | Test files | Test lines | Test cases (approx)            |
| -------------------- | ----------------------------------------------- | ----- | ------------ | ---------- | ---------- | ------------------------------ |
| `apps/web`           | The product UI and HTTP surface                 | 144   | 3,938        | 41         | 1,956      | 142 (144 pass in the last run) |
| `apps/worker`        | Runs queued jobs (expiry, audit)                | 7     | 125          | 2          | 168        | 3                              |
| `packages/auth`      | Accounts, sessions, tokens, throttle            | 20    | 1,684        | 5          | 1,253      | 84                             |
| `packages/config`    | Default numbers as JSON (ledger, TRG, trial)    | 11    | 211          | 3          | 129        | 10                             |
| `packages/core`      | Audit checks, env, crypto, SSRF-safe fetch      | 53    | 3,174        | 25         | 2,909      | 210                            |
| `packages/credits`   | Ledger math and service                         | 6     | 411          | 1          | 579        | 25                             |
| `packages/db`        | Schema, migrations, sites and audit data access | 58    | 2,335        | 19         | 3,956      | 174                            |
| `packages/i18n`      | Catalogs and translation                        | 326   | 348          | 2          | 168        | 15 (all pass)                  |
| `packages/jobs`      | Queues and handlers                             | 11    | 300          | 3          | 303        | 9                              |
| `packages/providers` | Email and search-data provider layer            | 36    | 1,725        | 6          | 1,047      | 44                             |
| `packages/tenancy`   | Workspaces, roles, invites                      | 9     | 582          | 1          | 827        | 37                             |
| `packages/ui`        | Tokens, components, patterns, motion            | 59    | 1,572        | 13         | 572        | 32                             |

Module lists (from the files):

- `packages/core/src`: `aeo-onpage`, `audit-job`, `audit-report`, `audit-runner`, `check-env`, `chunk-facts`, `crawl-plan`, `csv-import`, `cwv-budgets`, `eeat-signals`, `env`, `errors`, `flags`, `geo-readiness`, `html-audit`, `log`, `secret-scan`, `site-verification`, `structured-data`, `trial-events`, `voice-readiness`, plus `contracts/`, `crypto/`, `net/` (`safe-fetch`, `ip`).
- `packages/db/src`: `capabilities`, `dev`, `embedded`, `migrate`, `migrate-cli`, `restore-drill`, `schema`, `sites-entry`, `sv-audit-read`, `sv-audit-sink`, `sv-sites`, `sv-trg`, `sv-usage`, `sv-verification`.
- `packages/auth/src`: `config`, `http`, `mailer`, `oauth`, `password`, `pg-store`, `rate-limit`, `service`, `store`, `throttle`, `tokens`.
- `packages/providers/src`: `email-provider`, `file-email-provider`, `smtp-email-provider`, `sdk-import-rule`, `email/` (10 templates: verify, reset, password-changed, email-changed, invite, trial, weekly-digest, lockout, new-signin, signup-existing), `search-data/` (types, config, registry, errors; no vendor implementation).
- `packages/ui`: `tokens/` (color, space, radius, shadow, z, motion, breakpoints, themes, contrast check), `components/` (kit and gallery), `patterns/` (app-frame, admin-nav, command-palette, data-tools, locale-switcher, marketing-hero, suggest-banner, trial-banner, trial-landing), `motion/` (presets, count-up, radar sweep, celebration, reduced-motion).
- `apps/web/components`: admin-frame, auth-screen, bilingual-lockup, command-palette-host, jobs-table, locale-suggest, locale-switcher, logout-button, onboarding-form, profile-form, sites-table, staff-action, system-page, trial-banner-host, workspace-screen.
- `apps/web/lib` (35 non-test files): auth, session, tenancy, credits, sites, locale, security headers, rate limits, health, trial, and others.

## 4. Pages and API routes (from `apps/web/app`)

28 page files, each under `/ar` and `/en`. 3 API route files.

| Route (under `/[locale]/`)                                                    | Purpose                                           | State                                                            |
| ----------------------------------------------------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------- |
| `/`                                                                           | Landing (uses the free-trial copy)                | Real, static copy                                                |
| `/free-trial`                                                                 | Free trial landing                                | Real, static copy                                                |
| `/signup`                                                                     | Sign-up form                                      | Real, calls the auth API                                         |
| `/login`                                                                      | Sign-in form                                      | Real                                                             |
| `/login/mfa`                                                                  | Second-factor screen                              | Preview mock only, no MFA logic exists                           |
| `/verify`, `/verify/[token]`                                                  | Check-your-email screen, verification link target | Real                                                             |
| `/forgot`, `/reset/[token]`                                                   | Request and complete password reset               | Real                                                             |
| `/invite/[token]`                                                             | Accept a workspace invite                         | Real                                                             |
| `/offline`, `/rate-limited`                                                   | Notice pages                                      | Real                                                             |
| `/onboarding`                                                                 | Create first workspace                            | Real                                                             |
| `/today`                                                                      | Bare header                                       | Stub                                                             |
| `/w/[ws]/today`                                                               | Workspace home                                    | Real shell, little content (it shows no invented statistics)     |
| `/w/[ws]/sites`                                                               | Sites list, add site, ownership check, archive    | Real                                                             |
| `/w/[ws]/sites/[siteId]`                                                      | Site detail                                       | Real                                                             |
| `/w/[ws]/sites/[siteId]/audit`                                                | Audit results (read-only, five states)            | Real, but no audit can exist yet (crawl off, no start endpoint)  |
| `/w/[ws]/credits`                                                             | Credit balance and ledger                         | Real read of the ledger                                          |
| `/w/[ws]/members`                                                             | Members and invites                               | Real                                                             |
| `/w/[ws]/settings`                                                            | Profile, sessions, workspace settings             | Real                                                             |
| `/geo`                                                                        | Empty stub behind flag `geo` (404 when off)       | Stub                                                             |
| `/admin`, `/admin/users`, `/admin/workspaces`, `/admin/flags`, `/admin/audit` | Admin shell                                       | Fixtures, gated only by `?staff=1` (see gap G1)                  |
| `/admin/jobs`                                                                 | Queue counts by state                             | Real read of queue counts, gated only by `?staff=1` (see gap G1) |
| (also) `not-found`, `error`                                                   | Error pages                                       | Real                                                             |

API routes: `POST /api/auth/[action]` with these actions (from `apps/web/lib/auth-route.ts`): `signup`, `verify-email`, `login`, `logout`, `logout-all`, `request-password-reset`, `reset-password`; the route map shows those seven names (**UNVERIFIED** whether other actions exist outside the part I read). `GET /api/healthz`, `GET /api/readyz`.

Metadata routes added in PR #120: `/robots.txt`, `/sitemap.xml`, `/icon.svg`.

Headers: a per-request CSP nonce, no `unsafe-inline` for scripts, `style-src` still allows inline styles (listed as a known gap). Cookies are HttpOnly, SameSite=Lax. Origin check on POST (403 without or with a foreign Origin).

## 5. Database

Engine: PostgreSQL 18. CI uses the `postgres:18.7` service container (the authority). Local dev uses embedded PostgreSQL 18.6 (speed only). Roles: `app_owner` and `app_user` (NOLOGIN). Tenant context is set with `set_config(..., true)` inside each transaction. Migrations are forward-only; a lint script blocks destructive statements without a reason.

| Migration                                 | Adds                                                                                                                                                            |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0000 roles and schema                     | roles; `users`, `oauth_accounts`, `sessions`, `email_tokens`, `workspaces`, `memberships`, `credit_reservations`, `credit_ledger`, `audit_log`, `feature_flags` |
| 0001 ledger integrity                     | ledger constraints                                                                                                                                              |
| 0002 RLS, grants, auth functions          | row level security; SECURITY DEFINER auth functions                                                                                                             |
| 0003 auth function flows                  | more auth functions                                                                                                                                             |
| 0004 workspaces, roles, invites           | workspace and invite logic                                                                                                                                      |
| 0005 ledger expiry candidates             | expiry support                                                                                                                                                  |
| 0006 queue schema                         | pg-boss schema grants                                                                                                                                           |
| 0007 settings, profile, sessions, members | settings support                                                                                                                                                |
| 0008 rate limits                          | `rate_limits`                                                                                                                                                   |
| 0009, 0010 audit rows                     | user and auth events in `audit_log`                                                                                                                             |
| 0011 sv_sites                             | `sv_sites`, `sv_site_verifications`                                                                                                                             |
| 0012 providers, usage, limits             | `sv_data_providers`, `sv_plan_limits`, `sv_provider_bindings`, `sv_provider_usage`                                                                              |
| 0013 provenance, licences                 | `sv_source_licenses`, `sv_data_provenance`                                                                                                                      |
| 0014 score configs                        | `sv_score_configs`                                                                                                                                              |
| 0015 provider policies                    | `sv_provider_policies`                                                                                                                                          |
| 0016 verification hardening               | constraints                                                                                                                                                     |
| 0017 trigger notices                      | `sv_trg_notices`                                                                                                                                                |
| 0018 audit results                        | `sv_audit_runs`, `sv_audit_findings`                                                                                                                            |

Tables (24, counted by `create table` in the migrations; the pg-boss schema adds its own, **count of those UNVERIFIED**): users, oauth_accounts, sessions, email_tokens, workspaces, memberships, credit_reservations, credit_ledger, audit_log, feature_flags, rate_limits, sv_sites, sv_site_verifications, sv_data_providers, sv_plan_limits, sv_provider_bindings, sv_provider_usage, sv_source_licenses, sv_data_provenance, sv_score_configs, sv_provider_policies, sv_trg_notices, sv_audit_runs, sv_audit_findings.

Row level security (enabled and forced): audit_log, credit_ledger, credit_reservations, email_tokens, memberships, oauth_accounts, rate_limits, sessions, sv_audit_findings, sv_audit_runs, sv_data_provenance, sv_provider_bindings, sv_provider_usage, sv_site_verifications, sv_sites, sv_trg_notices, users, workspaces (18 tables). Not covered by RLS (global configuration): sv_data_providers, sv_plan_limits, sv_source_licenses, sv_score_configs, sv_provider_policies, feature_flags. Whether each of these is correct for a multi-tenant system is a review item (**UNVERIFIED**, not examined table by table here).

Retention rules: `sv_` tables have no DELETE grant (archive by status). ADR-011 sets 90 days for audit and crawl data; nothing enforces it yet.

## 6. Jobs (pg-boss)

Defined in `packages/jobs/src/queues.ts`. Each queue has a dead-letter queue and retry settings (provisional engineering numbers, TO VERIFY).

| Queue                  | Purpose                                                              | Retry                                               | State                                                   |
| ---------------------- | -------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------- |
| `system.test`          | Proof of retry and dead-letter                                       | 3                                                   | Test only                                               |
| `credits.expire-stale` | Release overdue credit reservations, every 5 minutes (`*/5 * * * *`) | 2                                                   | Defined and tested; runs only when a worker is deployed |
| `search.audit-run`     | One audit run per job                                                | 0 (a retry would add findings twice); expiry 1800 s | Wired, shipped OFF behind `AUDIT_CRAWL_ENABLED`         |

Worker: `apps/worker` (`main.ts`, `worker.ts`, `audit-wiring.ts`) with integration tests. The deploy step `pnpm deploy:prepare` runs migrations and installs the queues.

## 7. Audit checks: every finding code

Source of truth: `packages/core/src/audit-report.ts` (`FINDING_META`, `AREA_BY_CODE`). Severity is an **assistant proposal, provisional** (shown as provisional in the UI; the owner has not confirmed it). Status of every row: built and unit tested, runs only inside the audit job (crawl OFF), no real site ever audited. "Text en/ar" says whether `audit.finding.<code>` exists in the English and Arabic catalogs (the Arabic is seed text needing native review). The "PR" column is approximate and **UNVERIFIED** for the codes added in the first HTML-checks PR.

Counts: 46 codes. By severity: high 8, medium 12, low 12, info 14. By area: seo 24, trust 8, aeo 7, geo 5, voice 2. Three fallback texts also exist: `http_status` (any `http_status_NNN` code), `fetch_failed` (any `fetch_*` code), `unknown`.

| Code                           | Area  | Category      | Severity | PR   | Text en / ar |
| ------------------------------ | ----- | ------------- | -------- | ---- | ------------ |
| `noindex`                      | seo   | indexing      | high     | #97  | yes / yes    |
| `canonical_other_origin`       | seo   | indexing      | high     | #97  | yes / yes    |
| `canonical_invalid`            | seo   | indexing      | high     | #97  | yes / yes    |
| `canonical_multiple`           | seo   | indexing      | medium   | #97  | yes / yes    |
| `canonical_missing`            | seo   | indexing      | medium   | #97  | yes / yes    |
| `title_missing`                | seo   | content       | high     | #97  | yes / yes    |
| `title_empty`                  | seo   | content       | high     | #97  | yes / yes    |
| `title_multiple`               | seo   | content       | medium   | #97  | yes / yes    |
| `description_missing`          | seo   | content       | low      | #97  | yes / yes    |
| `description_empty`            | seo   | content       | low      | #97  | yes / yes    |
| `description_multiple`         | seo   | content       | low      | #97  | yes / yes    |
| `h1_missing`                   | seo   | structure     | medium   | #97  | yes / yes    |
| `h1_multiple`                  | seo   | structure     | low      | #97  | yes / yes    |
| `heading_skip`                 | seo   | structure     | low      | #97  | yes / yes    |
| `html_lang_missing`            | seo   | international | medium   | #97  | yes / yes    |
| `hreflang_invalid`             | seo   | international | medium   | #97  | yes / yes    |
| `hreflang_duplicate`           | seo   | international | medium   | #97  | yes / yes    |
| `hreflang_no_self`             | seo   | international | low      | #97  | yes / yes    |
| `hreflang_no_x_default`        | seo   | international | info     | #97  | yes / yes    |
| `viewport_missing`             | seo   | technical     | medium   | #97  | yes / yes    |
| `html_too_large`               | seo   | technical     | medium   | #97  | yes / yes    |
| `redirect_other_origin`        | seo   | crawl         | info     | #96  | yes / yes    |
| `robots_unreachable`           | seo   | crawl         | high     | #96  | yes / yes    |
| `start_disallowed`             | seo   | crawl         | high     | #96  | yes / yes    |
| `nojs_no_content`              | geo   | content       | high     | #109 | yes / yes    |
| `ai_crawler_blocked`           | geo   | crawl         | info     | #109 | yes / yes    |
| `aeo_no_question_headings`     | aeo   | content       | info     | #110 | yes / yes    |
| `aeo_question_no_answer`       | aeo   | content       | low      | #110 | yes / yes    |
| `eeat_not_https`               | trust | technical     | info     | #112 | yes / yes    |
| `eeat_no_author`               | trust | content       | low      | #112 | yes / yes    |
| `eeat_no_date`                 | trust | content       | low      | #112 | yes / yes    |
| `eeat_date_mismatch`           | trust | content       | low      | #112 | yes / yes    |
| `eeat_no_about_link`           | trust | content       | info     | #112 | yes / yes    |
| `eeat_no_contact_link`         | trust | content       | info     | #112 | yes / yes    |
| `eeat_no_policy_link`          | trust | content       | info     | #112 | yes / yes    |
| `voice_no_speakable`           | voice | content       | info     | #113 | yes / yes    |
| `voice_local_missing_property` | voice | structure     | low      | #113 | yes / yes    |
| `chunk_no_subheadings`         | geo   | structure     | info     | #115 | yes / yes    |
| `aeo_definition_not_first`     | aeo   | content       | info     | #117 | yes / yes    |
| `eeat_no_modified_date`        | trust | content       | info     | #117 | yes / yes    |
| `jsonld_invalid`               | aeo   | structure     | medium   | #108 | yes / yes    |
| `jsonld_no_type`               | aeo   | structure     | low      | #108 | yes / yes    |
| `jsonld_missing_property`      | aeo   | structure     | medium   | #108 | yes / yes    |
| `jsonld_faq_not_visible`       | aeo   | content       | medium   | #108 | yes / yes    |
| `jsonld_org_no_id`             | geo   | structure     | info     | #108 | yes / yes    |
| `jsonld_org_no_sameas`         | geo   | structure     | info     | #108 | yes / yes    |

Rule and word tables behind these checks (JSON-LD required properties, AI crawler tokens, question words, definition markers, link words, local business types) are assistant proposals marked TO VERIFY against schema.org, Google and provider documentation. Not done: any check against live AI answers (GEO measurement), Core Web Vitals measurement (needs a browser host), content scoring, per-bot display, answer-length range, the D1 score.

## 8. i18n

- Locale folders: `ar`, `de`, `en`, `es`, `fr`, `hi`, `id`, `pt-BR`, `tr`, `ur`. Enabled in code (`LOCALES`): `ar`, `en`. The other eight hold `null` values by design (English fallback) so nothing is half-translated.
- Message catalog: 689 strings per locale, in 31 namespaces (English counts): settings 103, audit 82, auth 62, sites 62, email 47, common 42, onboarding 33, errors 27, members 25, trial 23, system 22, today 21, admin 20, credits 18, nav 18, a11y 10, notifications 9, help 8, roles 8, empty 6, i18n 6, invite 6, command 5, consent 5, toast 5, marketing 4, security 4, format 3, pricing 2, tools 2, site 1. A test fixes the total at 689, so any addition must update the test.
- Email templates have their own catalog (`packages/providers/src/email/messages/{en,ar}.json`, 47 strings; these are the `email` namespace counted above).
- Arabic is seed text everywhere. `ARABIC_NEEDS_NATIVE_REVIEW` is `true` and a test keeps it so. A review sheet exists: `docs/reviews/arabic-review.csv` (740 rows) and `arabic-review.md`.
- Known: 423 catalog strings are not used by any screen yet. Catalog files must be nested objects. The language-suggestion templates are now read raw (PR #120).

## 9. Docs and ADRs

ADRs (11): 001 tooling and monorepo; 002 embedded PostgreSQL, container as authority; 003 queue on pg-boss; 004 multi-tenancy and RLS; 005 credit ledger math; 006 email template engine; 007 ORM and migrations; 008 first-party sessions; 009 search-visibility owner decisions; 010 database and deploy architecture; 011 retention and backups.

Other docs (about 8,500 lines in all):

- Top level: `00-master.md`, `README.md`, `STATE.md` (605 lines, the running log), `p0-spec.md`, `z-series-status.md`, `data-dictionary.md`, `ci-pending-workflow.md`, `instinct-next-prompt.md`.
- `architecture/`: system architecture, tech stack decision, global market and i18n, payments architecture, MCP and AI integrations.
- `build/`: build handbook, build plan tasks, engineering standards, risk register, status of 2026-12-03.
- `design/`: coverage checklists, brand and UX specs (parts 1 to 4), dashboard and admin spec, motion spec, visual identity spec, user copy system, P1 product screens, catalog seed, colour tokens.
- `product/`: PRD, decisions (and addendum), feature parity matrix, naming options, roadmap and definition of done, trial spec, differentiation.
- `runbooks/` (9): database migrations, deploy, deploy checklist, restore, rollback, rotate secrets, email setup, email authentication, provider options.
- `security/` (2): security architecture, threat model. `security-reviews/` (34 files): one per security task (T0.4 to T0.17, Z0.1 to Z3.3).
- `specs/` (3): search-visibility spec, addendum, execution plan.
- `reviews/`: forward obstacles, Arabic review sheet, run-locally guide, screenshots, and this file.

Many of these were written before the code and may disagree with it. A full read for drift is part of the planned revision (**UNVERIFIED** which files have drifted).

## 10. CI, tooling and security gates

One workflow, `.github/workflows/ci.yml`, run on push and pull request. Steps, in order: install with frozen lockfile; secret scan (PR range, or full history on main); migration lint; dependency audit (high and critical block); lint (eslint, prettier, token contrast, token lint, logical CSS, catalog check, no literal JSX text, migration lint); typecheck; Postgres service smoke test (connect, RLS, Arabic collation); tests (turbo); restore drill (migrate, seed, `pg_dump`, `pg_restore`, verify); build; HTTP end-to-end (sign-up to sign-out against the built app), plus Docker and pooler end-to-end scripts. Dependabot runs weekly for npm and GitHub Actions.

Rules held on every PR: every merge pinned to the tested SHA with CI green; no force-push; exact dependency pins and nothing under 14 days old; security work needs real negative tests and a review file; secret scan on every push.

Not present: branch protection (the token cannot set it, so merging by discipline); a staging environment; load tests; accessibility tests in a browser; visual regression; the token cannot change `.github/workflows`.

## 11. PRs #70 to #120

51 PRs. 49 merged, 2 closed without merging (#87 and #116, both replaced by a newer PR with the same title). Earlier PRs (#1 to #69) are outside this range; STATE.md lists T0.x work as merged PRs #1 to #35 and later (**UNVERIFIED** exact earlier count).

Merged PRs by theme (line counts from the GitHub PR records):

| Theme                                                                                          | PRs                                             | Merged | Lines         | Files |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------ | ------------- | ----- |
| Email, deploy and ops (T0.17 and Z0.9)                                                         | #70, #72, #73, #75, #88                         | 5      | +1415 / -24   | 36    |
| Docs, specs, ADRs, reviews                                                                     | #71, #74, #76, #78, #86, #103, #111, #118, #119 | 9      | +1941 / -2    | 41    |
| Search-visibility data model and providers (Z0.1 to Z0.7)                                      | #77, #79, #80, #81, #82, #83, #84               | 7      | +2646 / -50   | 50    |
| CI and guard rails (container, pooler, SDK rule)                                               | #85, #90, #92                                   | 3      | +565 / -3     | 12    |
| Gates, ownership, triggers, CSV (Z1.x)                                                         | #89, #91, #93, #94                              | 4      | +2270 / -3    | 27    |
| Audit engine (Z2.x: CWV, robots and frontier, HTML checks, tables, runner, job, report, texts) | #95, #96, #97, #98, #99, #100, #101, #102       | 8      | +2858 / -12   | 50    |
| Sites and audit screens, pg-boss wiring (Z3.0 to Z3.3)                                         | #104, #105, #106, #107                          | 4      | +3219 / -674  | 69    |
| GEO, AEO, trust, voice, chunk checks and area labels (Z3.4 to Z3.12)                           | #108, #109, #110, #112, #113, #114, #115, #117  | 8      | +1723 / -134  | 143   |
| Fixes and SEO files (Dec 5 evening)                                                            | #120                                            | 1      | +133 / -7     | 11    |
| Total merged                                                                                   |                                                 | 49     | +16770 / -909 | 439   |

Zero deletions: across the evening session, every PR's `git diff --diff-filter=D` was empty. The -909 above is edited lines inside files, not deleted files.

All PRs:

| PR   | Title                                                                              | Result             | Lines        | Files |
| ---- | ---------------------------------------------------------------------------------- | ------------------ | ------------ | ----- |
| #70  | T0.17: SMTP email adapter driven by env                                            | merged             | +695 / -20   | 17    |
| #71  | docs: search-visibility addendum (coverage, providers, free-first order), verbatim | merged             | +405 / -0    | 3     |
| #72  | T0.17 part 2: jobs install step, deploy:prepare, Dockerfile                        | merged             | +210 / -4    | 9     |
| #73  | T0.17 part 3: backup and restore scripts, runbook                                  | merged             | +175 / -0    | 5     |
| #74  | docs: search-visibility execution plan (merges S0-S8 and Z0-Z8)                    | merged             | +82 / -0     | 2     |
| #75  | docs: deploy checklist with env table and ordered steps                            | merged             | +74 / -0     | 3     |
| #76  | docs: ADR-009 owner decisions and email/hosting options                            | merged             | +62 / -0     | 3     |
| #77  | Z0.1: sv_sites and ownership challenges tables                                     | merged             | +539 / -14   | 8     |
| #78  | docs: UX specs for post-P0 screens, standards, fonts, Arabic review checklist      | merged             | +334 / -0    | 3     |
| #79  | Z0.2: provider abstraction (types, config, registry)                               | merged             | +547 / -0    | 8     |
| #80  | Z0.3: provider catalog, plan limits, bindings, usage log                           | merged             | +547 / -15   | 7     |
| #81  | Z0.4: provenance labels and source license register                                | merged             | +376 / -19   | 7     |
| #82  | Z0.5: versioned score configs                                                      | merged             | +265 / -0    | 7     |
| #83  | Z0.6: provisional switch triggers (notify only)                                    | merged             | +200 / -0    | 7     |
| #84  | Z0.7: provisional TRG values (notify-only)                                         | merged             | +172 / -2    | 6     |
| #85  | Z0.8: build and run the container image in CI                                      | merged             | +196 / -2    | 5     |
| #86  | ADR-010: database and deploy architecture                                          | merged             | +65 / -0     | 2     |
| #87  | Z0.9: SMTP TLS, STARTTLS and AUTH test                                             | closed, not merged | +260 / -0    | 2     |
| #88  | Z0.9: SMTP TLS, STARTTLS and AUTH test                                             | merged             | +261 / -0    | 2     |
| #89  | Z1.0: quota gate, usage recorder, provenance writer                                | merged             | +464 / -0    | 5     |
| #90  | Z1.1: pooler-mode check in CI                                                      | merged             | +199 / -1    | 4     |
| #91  | Z1.2: site ownership check (injected lookups, no network)                          | merged             | +862 / -2    | 11    |
| #92  | feat: SDK import lint rule (providers only)                                        | merged             | +170 / -0    | 3     |
| #93  | feat: notify-only TRG evaluator and notices table                                  | merged             | +621 / -0    | 7     |
| #94  | feat: CSV import parser and validator                                              | merged             | +323 / -1    | 4     |
| #95  | feat: Core Web Vitals budgets and checker                                          | merged             | +120 / -2    | 5     |
| #96  | feat: robots.txt (RFC 9309) and crawl frontier                                     | merged             | +321 / -1    | 4     |
| #97  | feat: HTML on-page audit checks                                                    | merged             | +345 / -1    | 4     |
| #98  | feat: audit runs and findings tables                                               | merged             | +433 / -0    | 6     |
| #99  | feat: audit runner with injected fetcher and db sink                               | merged             | +757 / -1    | 7     |
| #100 | feat: audit job entry point (off by default)                                       | merged             | +266 / -2    | 6     |
| #101 | feat: audit report model (grouping, provisional severity)                          | merged             | +230 / -1    | 4     |
| #102 | feat: audit finding texts (en, ar seed)                                            | merged             | +386 / -4    | 14    |
| #103 | docs: Z-series status and owner-decision roll-up                                   | merged             | +50 / -0     | 1     |
| #104 | Z3.0: audit job wired into pg-boss behind the flag (ships off)                     | merged             | +381 / -17   | 13    |
| #105 | Z3.1: tenant sites service in packages/db                                          | merged             | +271 / -280  | 4     |
| #106 | Z3.2: sites screens (list, add, ownership check, archive)                          | merged             | +1337 / -59  | 28    |
| #107 | Z3.3: audit results page (read-only) and nested audit catalog fix                  | merged             | +1230 / -318 | 24    |
| #108 | Z3.4: JSON-LD structured data checks                                               | merged             | +322 / -13   | 17    |
| #109 | Z3.5: AI crawler access and no-JS content checks (B5)                              | merged             | +228 / -12   | 19    |
| #110 | Z3.6: on-page AEO facts (C1 first slice)                                           | merged             | +220 / -13   | 18    |
| #111 | Z3.7: forward obstacle review (docs only)                                          | merged             | +66 / -0     | 2     |
| #112 | Z3.8: E-E-A-T supporting signals as facts (C8 first slice)                         | merged             | +321 / -13   | 19    |
| #113 | Z3.9: voice readiness facts (C7 first slice)                                       | merged             | +153 / -12   | 17    |
| #114 | Z3.10: area labels on audit results; status refresh                                | merged             | +205 / -39   | 17    |
| #115 | Z3.11: chunkability facts (B5.4)                                                   | merged             | +155 / -12   | 17    |
| #116 | Z3.12: definition-first and last-updated checks                                    | closed, not merged | +117 / -20   | 18    |
| #117 | Z3.12: definition-first and last-updated checks                                    | merged             | +119 / -20   | 19    |
| #118 | ADR-011: retention and backups                                                     | merged             | +25 / -2     | 2     |
| #119 | Review pack: Arabic sheet, run-locally guide, screenshots                          | merged             | +852 / -0    | 23    |
| #120 | Fix suggest template error; add robots.txt, sitemap, icon                          | merged             | +133 / -7    | 11    |

## 12. Built, stubbed, missing

Built and tested (not running anywhere): sign-up, verify, sign-in, sign-out, reset, sessions, throttle; workspaces, roles, invites; credit ledger with expiry job; settings, members, credits pages; security headers and rate limits; email templates (ar, en) with a file provider and an SMTP adapter; audit engine and 46 checks; sites screens and ownership check logic; tenant-scoped data access; provider cost gate and usage log; provisional switch triggers (notify only); CSV import parser; design tokens, components, motion; Docker image; backup and restore scripts with a CI drill.

Stubbed or mock:

- `/login/mfa` (preview mock), `/today`, `/geo` (empty), admin screens (fixtures behind `?staff=1`), trial banner (`getTrialState()` returns null so it never shows), command palette items (few), weekly digest and trial emails (templates only, nothing sends them), digest unsubscribe link (no route).
- Sign-up and login "mocks" in `apps/web/mocks/auth` exist for previews and are only active outside production.

Missing (nothing in code): billing and payments; plans and pricing page; terms and privacy pages; legal text; real MFA; Google sign-in flow (config slots only); Turnstile or other bot check (config slots only); real email sending (needs an account); notification channels for trigger notices; start-an-audit endpoint and button; crawl politeness (serial crawl, no delay, no robots cache or sitemap reading); Core Web Vitals measurement; GEO measurement (AI answer sampling), reports, scores; account deletion and data export; retention jobs; monitoring and alerting (Sentry is an optional disabled dependency; no uptime check); structured logging sink; per-page SEO metadata (titles, descriptions, canonical, Open Graph) for the public pages (**UNVERIFIED**, not read in full); favicon set beyond one placeholder SVG; production host, domain, TLS; backups running anywhere.

## 13. Open owner decisions, with my recommendation

Recommendations are assistant proposals for the owner to accept or change. They are not decisions. Items 1 to 15 are from `docs/z-series-status.md`; items 16 and up were found in code and docs.

| #   | Decision                                                                           | Recommendation                                                                                                                                                                                                      |
| --- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Hosting and where the crawler runs                                                 | One small VPS running the existing container image (ADR-010 default); keep the crawler as a separate worker process so it can move. Owner picks the provider and pays.                                              |
| 2   | Crawler name (robots.txt token and user agent)                                     | Choose a name tied to the product domain with a public info page URL in the user agent. Needs the domain first.                                                                                                     |
| 3   | When to switch the audit on; per-plan limits                                       | After items 1, 2, 4 and a first run on the owner's own site only. Start with free-mode caps of zero beyond the owner's verified sites.                                                                              |
| 4   | Email account and sender, backup storage and key holder, domain and TLS            | Transactional email from a subdomain of the product domain; SPF, DKIM, DMARC per the runbook. Backup bucket separate from the host; key held by the owner. Retention and backup schedule already decided (ADR-011). |
| 5   | How verified-site expiry works                                                     | Re-check on a signal plus a periodic re-check (period TO VERIFY); never "never". Current TTL constant is 72 hours for challenges (TO VERIFY).                                                                       |
| 6   | Notice delivery channel for trigger notices                                        | In-app first, email second; both only after a real email sender exists.                                                                                                                                             |
| 7   | Confirm severity labels                                                            | Review the table in section 7 once; keep them provisional until real audit data exists.                                                                                                                             |
| 8   | Native Arabic review                                                               | The owner is doing it with the review sheet. Keep the flag true until done.                                                                                                                                         |
| 9   | Legal review of terms and privacy; Google OAuth approvals                          | Needed before any real customer. Start with the legal pages (none exist). OAuth approval can wait for a later phase.                                                                                                |
| 10  | Retention and erasure                                                              | Decided in ADR-011 (90 days audit and crawl data; account data until deletion request). Remaining: build the delete-my-data option and the reviewed change to the archive-only rule.                                |
| 11  | Can an agency manage a client's domain                                             | Keep one verified owner per domain for launch; add an "agency access" delegation model later with its own ADR.                                                                                                      |
| 12  | Which locales go live first                                                        | Arabic and English only for launch. Add others only with native review each.                                                                                                                                        |
| 13  | Crawl go-live as a code change or an env switch                                    | Keep it a code change plus deploy for launch (reviewable gate). Revisit when there are paying customers.                                                                                                            |
| 14  | Answer-length range and the D1 score design                                        | Do not show any score until there is real audit data. Collect facts first, then design the score with the owner.                                                                                                    |
| 15  | Real-browser check                                                                 | Owner is doing it now with the screenshots and the run-locally guide.                                                                                                                                               |
| 16  | Password minimum length (12 is TO VERIFY)                                          | Keep 12 and check it against current NIST guidance.                                                                                                                                                                 |
| 17  | Admin subdomain and 12-hour staff session                                          | Separate admin hostname, staff identity from a real role in the database, short sessions. Replace `?staff=1` first (gap G1).                                                                                        |
| 18  | Plans, pricing, billing model                                                      | Product decision first (what is sold, in what currency, which payment provider; Saudi payment methods matter). Then an ADR. No payments code until then.                                                            |
| 19  | Product name and domain (naming options exist in `docs/product/naming-options.md`) | Owner chooses; the brand "Rasad" is used in the interface today. Domain is needed for email, TLS, crawler name.                                                                                                     |
| 20  | Trial settings (only the 7-day length is decided)                                  | Keep other limits as provisional config; decide when billing is decided.                                                                                                                                            |
| 21  | Invite message limit (500 characters is a local guard)                             | Keep unless product asks otherwise.                                                                                                                                                                                 |
| 22  | Which public pages to add (about, pricing, contact, blog, help)                    | Terms, privacy, and contact first (needed by the sign-up checkbox and by the E-E-A-T checks the product itself recommends).                                                                                         |
| 23  | Monitoring and incident contact                                                    | Pick an error tracker (Sentry is already a disabled option), an uptime check, and a person who gets the alert. Needs accounts.                                                                                      |

## 14. Gap list to reach a professional global standard

Severity here is my judgement. "Owner" means it needs an owner decision or account first.

### Security and trust

- **G1 (high, no owner needed). FIXED in the PR after this inventory (migration 0019, `staff_members`, `auth_is_staff`; see `docs/security-reviews/g1-staff-gate.md`). Text below describes the state at `ec9a90d`.** Admin pages are protected only by `?staff=1` in the URL (`apps/web/lib/admin-shell.ts`, labelled a fixture). Any signed-in user who adds `?staff=1` can open `/admin/jobs` and see real queue counts (counts only, no payloads), and the other admin screens (fixtures). Fix before any real user: a real staff role check, in the database, with a negative test and a security review file.
- G2 (medium). No real MFA; login throttle is in memory (resets on restart, not shared between instances); failed login, sign-up and reset write no audit rows; `style-src` allows inline styles; pg-boss errors are swallowed. All listed in `z-series-status.md`.
- G3 (medium, owner). No bot protection on sign-up (Turnstile slot unused). No email verification of real delivery since no sender exists.
- G4 (medium). No dependency review beyond `pnpm audit`; one moderate advisory (esbuild, dev only); an embedded-postgres beta package (dev only).
- G5 (low). Secret scan has a known old-commit exception in range checks; the standard `pnpm prepush` stops on it (forward-obstacles review).
- G6 (UNVERIFIED). No external penetration test, no threat-model refresh since the audit engine was added, no review of the crawler's SSRF protection against a real network (safe-fetch has a test suite; the crawl has never run).

### Compliance and legal (owner)

- G7 (high). No terms page, no privacy page, no cookie or consent handling beyond a catalog namespace (`consent`). The sign-up checkbox text exists; its link target is **UNVERIFIED** (no `/terms` or `/privacy` route exists).
- G8 (high). No account deletion or data export. ADR-011 decides the rules; nothing is built.
- G9 (UNVERIFIED). Saudi PDPL and GDPR mapping, data residency choice, processor list, and breach procedure are not written.
- G10. Crawler etiquette is a legal and trust matter: robots.txt handling exists, but no crawl delay, no published crawler info page, no owner-set name.

### Product completeness

- G11. No billing, plans or pricing. No way to buy.
- G12. No way to start an audit from the UI; the audit results page is always empty today.
- G13. GEO and AEO measurement (what AI engines say about the site) does not exist; only on-page readiness facts do. This is the headline promise of the product, so it is the largest product gap.
- G14. No scores, no reports, no history or trends, no alerts, no competitor view, no keyword or rank data (the provider layer exists, with no provider).
- G15. Landing page is only the free-trial copy; no pricing, about, contact, blog or help pages.
- G16. Trial banner never shows; trial logic is config only.
- G17. Email: nothing sends the weekly digest or trial emails; digest unsubscribe route missing.
- G18. Visual design is minimal: the screens render but look plain. Design specs exist in `docs/design`; the implementation covers a fraction.

### Quality and operations

- G19. No production environment, host, domain, TLS, or deploy ever run end to end outside CI containers.
- G20. No monitoring, alerting, error tracking, uptime check, log shipping, or dashboards.
- G21. Backups: scripts and a CI drill exist; nothing runs on a schedule; no off-host storage; the monthly restore test is not set up.
- G22. No staging environment; no load or performance test; the "switch under 300 ms p75 on 4G" target is TO VERIFY.
- G23. No browser-level tests (end-to-end with a real browser, accessibility, visual regression). The HTTP end-to-end script cannot test server actions (workspace creation, settings, language switch by click). The owner's real-browser check is pending.
- G24. Branch protection not set (token limit), so CI green is enforced by discipline only.
- G25. Docs may disagree with code (many were written first). 605-line `STATE.md` is a log, not a summary.
- G26. i18n: 423 strings unused by screens; eight locales empty; no translation workflow or review tool; Arabic needs native review; plural and number formats are tested only for ar and en.
- G27. Per-page SEO metadata, Open Graph, structured data of our own site (the product recommends these to customers, so its own pages should pass its own audit) are not checked (**UNVERIFIED**).
- G28. Accessibility: tokens pass a contrast check and there are skip links, but there is no screen-reader or keyboard audit of the real pages (**UNVERIFIED**).

### Suggested order for the revision (assistant proposal)

1. G1 admin gate, then G2 audit rows for auth events.
2. Legal pages and consent (G7), once the owner supplies or approves text.
3. A page-metadata pass and a self-audit of our own public pages (G27, G15).
4. Owner items 1, 2, 4, 19 (host, crawler name, email, domain) so the engine can run once on the owner's own site.
5. Start-an-audit endpoint and UI (G12), crawl politeness (delay, robots cache), then the first real audit.
6. Monitoring and backups (G20, G21).
7. Billing decision and ADR (G11), then trial wiring (G16).
8. GEO measurement design (G13) with real audit data in hand, then scores (D1).
9. Visual polish and the full design spec pass (G18), then locale expansion (G26).

## 15. What was not checked

- Table list in a live database (section 5), the full auth action list, per-table RLS correctness, drift between each doc and the code, public page metadata, the sign-up checkbox link, PRs before #70, test counts by actual run for packages other than web (144 pass) and i18n (15 pass).
- All numbers marked provisional in code are still provisional. None was invented for this file.
