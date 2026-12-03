# Project state

Status: T-DOCS through T0.11.5 and the owner defaults (PR #19, `36a1677`) are merged. `main` CI is green. T0.I1 locale middleware is the current task. T0.3–T0.8 stay blocked. Dependabot is left alone.

Status: T-DOCS through the owner defaults (PR #19, `36a1677`) are merged and `main` CI is green. T0.I1 is PR #22. T0.I2 locale switcher is the current task on `cursor/t0-i2-locale-switcher-8610`, based on `main`. T0.3–T0.8 stay blocked.

Status: T-DOCS through the owner defaults are merged. T0.I1 is PR #22 and T0.I2 is PR #23, both CI-green and based on `main`. T1.T3 free-trial landing is the current task on `cursor/t1-t3-free-trial-8610`. T0.3–T0.8 stay blocked.

Status: T-DOCS through T1.T3 are open or merged. T1.T3 free-trial CI is green (PR #24). T1.D1 data tools are the current task on `cursor/t1-d1-data-tools-8610`, based on `main`. T0.3–T0.8 stay blocked.

Status: T1.D1 data tools CI is green (PR #25). T1.D9 Super-Admin shell is the current task on `cursor/t1-d9-admin-shell-8610`, based on `main`. T0.3–T0.8 stay blocked.

Status: T1.D9 Super-Admin shell CI is green (PR #26). T1.T5 trial banner is the current task on `cursor/t1-t5-trial-banner-8610`, based on `main`. T0.3–T0.8 stay blocked.

Status: T1.T5 trial banner CI is green (PR #27). T1.I5 locale suggestion is the current task on `cursor/t1-i5-locale-suggest-8610`, based on `main`. T0.3–T0.8 stay blocked.

Status: T1.I5 locale suggestion CI is green (PR #28). T1.T4 trial signup query is the current task on `cursor/t1-t4-trial-signup-8610`, based on `main`. T0.3–T0.8 stay blocked.

Status: T1.T4 trial signup CI is green (PR #29). The marketing home is the current task on `cursor/t1-m1-marketing-home-8610`, based on `main`. T0.3–T0.8 stay blocked.

Status: The marketing home CI is green (PR #30). T1.T2 trial config is the current task on `cursor/t1-t2-trial-config-8610`, based on `main`. T0.3–T0.8 stay blocked.

Status: T1.T2 trial config CI is green (PR #31). T1.T6 trial emails are the current task on `cursor/t1-t6-trial-emails-8610`, based on `main`. T0.3–T0.8 stay blocked.

Status: T1.T6 trial emails CI is green (PR #32). T1.T8 trial funnel events are the current task on `cursor/t1-t8-trial-events-8610`, based on `main`. T0.3–T0.8 stay blocked.

## Done

- Setup: AGENTS.md, docs/00-master.md, docs/p0-spec.md, docs/STATE.md.
- T0.1: monorepo, strict TypeScript, ESLint, Prettier, husky, secret scan, layering lint rule, minimal CI, ADR-001. Merged PR #1 (`60b2976`).
- T0.2: env validation (Zod), `.env.example`, `FileEmailProvider`, embedded Postgres via `pnpm db:dev`, CI PostgreSQL 18.7 service container, ADR-002. Merged PR #2 (`a5106a2`).
- T-DOCS: documentation set under `docs/`. Index: `docs/README.md`. Merged PR #5 (`1451047`).
- T0.9: Arabic and English email templates, HTML and text parts, `FileEmailProvider` previews, ADR-006. Merged PR #6 (`98f67d6`).
- T0.10.1–T0.10.6: tokens, RTL shell, 541-key catalogs, Arabic normalization, component kit, CSS/canvas motion. Merged PRs #7, #8, #10–#13.
- T0.11.1–T0.11.5: app frame, command palette, system pages, mocked auth, display-only workspace screens. Merged PRs #14–#18 (`e1c664b`).

## Current task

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
- Do not start T0.3. Do not write or change ADR-004, ADR-005, or the credits ledger. Credits UI is display-only from API values.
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

## Pending approvals

ADR-004 and ADR-005 stay proposed. T0.3–T0.8 stay blocked. Password minimum 12 is still TO VERIFY.

## Next step

After T0.I1 is green, T0.I2 the language switcher. Do not start T0.3–T0.8. Credits stay display-only. Arabic catalog copy still needs native-speaker review.

After T0.I2 is green, the next unblocked UI is the trial landing or the dashboard shell, both against mocks. Do not start T0.3–T0.8. Credits stay display-only. Arabic catalog copy still needs native-speaker review.

After the free-trial page is green, the next unblocked screen is the dashboard shell against mocks. Do not start T0.3–T0.8. Credits stay display-only. Arabic catalog copy still needs native-speaker review.

After T1.D1 is green, the next unblocked screen can be the Super-Admin shell against the staff fixture. Do not start T0.3–T0.8. Do not add an audit_log table. Credits stay display-only. Arabic catalog copy still needs native-speaker review.

Do not start T0.3–T0.8. Do not add an audit_log table or a staff SSO flow. Credits stay display-only. Arabic catalog copy still needs native-speaker review. The admin subdomain and the 12-hour staff session are still TO DECIDE.

Do not start T0.3–T0.8. Credits stay display-only. Arabic catalog copy still needs native-speaker review. The plans destination and the one-prompt-per-session upgrade rule are only partly covered: the banner can be dismissed for the session, and there is no plans page yet.

## Open items (T1.T5 trial banner)

- TO DO: wire the trial banner to real trial data. `apps/web/lib/trial-state.ts` `getTrialState()` returns null, so the banner is hidden for every user. The hard-coded demo values (7 days, 12 credits) were removed from the layout. Task number: T0.11 (dashboard with credits balance) is the first task that can supply real data, and it needs T0.6 (workspaces) and T0.7 (ledger). This assignment is my inference. TO CONFIRM by Othman.
- OPEN: the web tests log `IntlError: FORMATTING_ERROR` for two strings called without their variables: `trial.banner.daysLeft` ("days") before `fillTrialDays`, and the command palette empty label ("query"). Tests pass. Not fixed here, separate PR.

Do not start T0.3–T0.8. Credits stay display-only. Arabic catalog copy still needs native-speaker review.

Do not start T0.3–T0.8. Do not start a trial record in this task. Credits stay display-only. Arabic catalog copy still needs native-speaker review.

Do not start T0.3–T0.8. Credits stay display-only. Arabic catalog copy still needs native-speaker review. The home page does not invent statistics.

Do not start T0.3–T0.8. Do not derive a credit balance from these limits. Credits stay display-only. Arabic catalog copy still needs native-speaker review. Limits other than the 7-day length are still proposed.

Do not start T0.3–T0.8. Do not invent trial insights or credit balances in email. Arabic catalog copy still needs native-speaker review.

Do not start T0.3–T0.8. Do not send these events to a vendor from this task. Credits stay display-only. Arabic catalog copy still needs native-speaker review.
