# Project state

Status: T-DOCS (#5), T0.9 (#6), and T0.10.1 (#7, `43effba`) are merged. T0.10.2 (typography and RTL foundation) is the current task on `cursor/t0-10-2-rtl-foundation-8610`, updated onto `main`. T0.3–T0.8 stay blocked.

## Done

- Setup: AGENTS.md, docs/00-master.md, docs/p0-spec.md, docs/STATE.md.
- T0.1: monorepo, strict TypeScript, ESLint, Prettier, husky, secret scan, layering lint rule, minimal CI, ADR-001. Merged PR #1 (`60b2976`).
- T0.2: env validation (Zod), `.env.example`, `FileEmailProvider`, embedded Postgres via `pnpm db:dev`, CI PostgreSQL 18.7 service container, ADR-002. Merged PR #2 (`a5106a2`).
- T-DOCS: documentation set under `docs/`. Merged PR #5 (`1451047`).
- T0.9: email templates and ADR-006. Merged PR #6 (`98f67d6`).
- T0.10.1: design tokens and the contrast gate. Merged PR #7 (`43effba`).

## Current task

T0.10.1 is on this branch (tokens and contrast gate). T0.10.2 adds the Next.js app: `/ar` renders `lang="ar" dir="rtl"`, `/en` renders `lang="en" dir="ltr"`, self-hosted IBM Plex Sans Arabic (OFL, two subsets, under 120 KB), logical CSS, and a bilingual lockup with no letter-spacing.

## How to run

```sh
pnpm install --frozen-lockfile
pnpm lint && pnpm typecheck && pnpm test
pnpm db:dev                      # embedded PostgreSQL 18 on 127.0.0.1:54320, data in ./tmp/pgdata
pnpm --filter @seo-geo/core check-env   # app boot guard: exits 1 on a bad environment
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
- Arabic user-facing copy needs native-speaker review before it is treated as final.

## Decisions

- ADR-001: tooling and monorepo choices.
- ADR-002: embedded PostgreSQL (dev only) vs CI service container `postgres:18.7` (authority for RLS). Embedded build 18.6.0-beta.19, UTF8 plus ICU `ar` collation in both.
- ADR-004 (RLS) and ADR-005 (ledger math) remain PROPOSED. No migrations until the owner approves them. This task does not change them.
- Palette v2 is the color source. The app default is light. Dark tokens cover the Night Observatory scene. Two dark text colors (`danger`, `warning-text`) are proposals because the light hexes fail AA on night backgrounds. See `packages/ui/tokens/ADJUSTMENTS.md`.
- No external accounts or secrets in P0 yet.

## Known issues

- Branch protection is not available through the repo token (and likely not on this plan): follow "PR, merge only when CI is green" by discipline.
- TypeScript 7 is not used until typescript-eslint supports it.
- `embedded-postgres` is a beta package from one maintainer without npm provenance (devDependency only).
- Supabase PostgreSQL 18 availability is TO VERIFY (see ADR-002).
- Dependabot PR #4 is open and is not part of this work.
- `docs/STATE.md` will conflict with PR #5 and PR #6. Keep each update.
- Z-index steps and the soft light shadow are our scale. Part 1 does not list z-index numbers. Breakpoints match Part 2 §9.1, which marks them proposed.
- First-view fonts are IBM Plex Sans Arabic 400 only (Latin + Arabic subsets). Readex Pro and JetBrains Mono are deferred so the 120 KB / two-file target holds. Skip-link labels in the locale layout are temporary until the catalog is wired in T0.10.3. Arabic still needs native-speaker review.
- Next.js default 404/500 pages are still the framework pages. Our system pages are T0.11.3.

## Pending approvals

ADR-004 and ADR-005 stay proposed. T0.3 is blocked. Othman should confirm the two proposed dark text colors in `packages/ui/tokens/ADJUSTMENTS.md`.

## Next step

After T0.10.2 is green, T0.10.3 i18n catalogs and next-intl, stacked on this branch because the locale layout is here. Do not start T0.3–T0.8.
