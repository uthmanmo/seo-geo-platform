# Project state

Status: T0.1 done and merged (PR #1, main 60b2976, CI green). T0.2 implemented on branch `t0-2-local-env`, waiting for the owner to open the PR and merge after green CI.

## Done

- Setup: AGENTS.md, docs/00-master.md, docs/p0-spec.md, docs/STATE.md.
- T0.1: monorepo, strict TypeScript, ESLint, Prettier, husky, secret scan, layering lint rule, minimal CI, ADR-001.

## Current task

T0.2 (replaced by the environment addendum, no Docker): env validation with Zod and `.env.example`, `FileEmailProvider`, embedded Postgres via `pnpm db:dev`, CI PostgreSQL service container and smoke test, ADR-002.

## How to run

```sh
pnpm install --frozen-lockfile
pnpm lint && pnpm typecheck && pnpm test
pnpm db:dev                      # embedded PostgreSQL 18 on 127.0.0.1:54320, data in ./tmp/pgdata
pnpm --filter @seo-geo/core check-env   # app boot guard: exits 1 on a bad environment
pnpm prepush                     # REQUIRED before every push: secret scan (staged diff + full history)
```

Copy `.env.example` to `.env` for local values (git-ignored). Dev emails are written to files by `FileEmailProvider` (default folder `./tmp/mail`).

## Rules added by the owner (2026-12-03)

- Git hooks do not run in this environment. Before every push run `pnpm prepush` and paste its output. Never push if it fails. Never write real secrets into any file, log or commit. (AGENTS.md rule 16 and addendum item 9.)
- Pull requests: the owner opens the PR and squash-merges after green CI. The agent pushes the branch and gives the PR link. The repo token has no pull-request permission and must not get more.
- Dependencies: exact pins, versions shown to the owner before pinning, none newer than 14 days (no exceptions).
- Deletions of project files need the owner's approval; every deletion or overwrite is reported.

## Decisions

- ADR-001: tooling and monorepo choices.
- ADR-002: embedded PostgreSQL (dev only) vs CI service container `postgres:18.7` (authority for RLS). Embedded build 18.6.0-beta.19, UTF8 plus ICU `ar` collation in both.
- Pending owner approval before T0.3: ADR-004 (RLS design) and ADR-005 (ledger math). No migrations until approved.
- No external accounts or secrets in P0 yet. Sentry, Turnstile and Google OAuth stay behind interfaces that are disabled when their env vars are absent (the env schema already treats them as optional pairs).

## Known issues

- Branch protection is not available through the repo token (and likely not on this plan): follow "PR, merge only when CI is green" by discipline.
- TypeScript 7 is not used until typescript-eslint supports it.
- `embedded-postgres` is a beta package from one maintainer without npm provenance (devDependency only).
- Supabase PostgreSQL 18 availability is TO VERIFY (see ADR-002).

## Pending approvals

ADR-004 (RLS design) and ADR-005 (ledger math) are written as PROPOSED documents on `t0-2-local-env`. No migrations or schema code exist. T0.3 is blocked until the owner approves both.

## Next step

Owner opens the PR for `t0-2-local-env`; after CI is green I add the CI container results to ADR-002. Then wait for approval of ADR-004 and ADR-005 before T0.3.
