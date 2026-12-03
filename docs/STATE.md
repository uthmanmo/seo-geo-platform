# Project state

Status: T-DOCS is merged (PR #5, `1451047`). T0.9 (email templates) is the current task on `cursor/t0-9-email-templates-8610`, updated onto `main`. T0.3–T0.8 stay blocked.

## Done

- Setup: AGENTS.md, docs/00-master.md, docs/p0-spec.md, docs/STATE.md.
- T0.1: monorepo, strict TypeScript, ESLint, Prettier, husky, secret scan, layering lint rule, minimal CI, ADR-001. Merged PR #1 (`60b2976`).
- T0.2: env validation (Zod), `.env.example`, `FileEmailProvider`, embedded Postgres via `pnpm db:dev`, CI PostgreSQL 18.7 service container, ADR-002. Merged PR #2 (`a5106a2`).
- T-DOCS: documentation set under `docs/`. Index: `docs/README.md`. Merged PR #5 (`1451047`).

## Current task

T0.9: Arabic and English email templates (verify, reset, invite, signup-existing, lockout, new sign-in, password changed, email changed, weekly digest), HTML and text parts, previews written by `FileEmailProvider`. ADR-006. Deliverability requirements in `docs/runbooks/email-authentication.md` (no DNS records invented).

## How to run

```sh
pnpm install --frozen-lockfile
pnpm lint && pnpm typecheck && pnpm test
pnpm db:dev                      # embedded PostgreSQL 18 on 127.0.0.1:54320, data in ./tmp/pgdata
pnpm --filter @seo-geo/core check-env   # app boot guard: exits 1 on a bad environment
pnpm email:preview               # sample emails in ./tmp/mail (HTML + text)
pnpm prepush                     # REQUIRED before every push: secret scan (staged diff + full history)
```

Copy `.env.example` to `.env` for local values (git-ignored). Dev emails are written to files by `FileEmailProvider` (default folder `./tmp/mail`).

## Rules added by the owner (2026-12-03)

- Git hooks do not run in this environment. Before every push run `pnpm prepush` and paste its output. Never push if it fails. Never write real secrets into any file, log or commit. (AGENTS.md rule 16 and addendum item 9.)
- Dependencies: exact pins, versions shown to the owner before pinning, none newer than 14 days (no exceptions).
- Deletions of project files need the owner's approval; every deletion or overwrite is reported.
- Do not start T0.3. Do not write or change ADR-004, ADR-005, or the credits ledger. Credits UI is display-only from API values.
- Statements marked TO VERIFY stay unverified. Do not invent prices, quotas, or statistics.
- Arabic user-facing copy needs native-speaker review before it is treated as final. The imported catalog seed is flagged for that review.

## Decisions

- ADR-001: tooling and monorepo choices.
- ADR-002: embedded PostgreSQL (dev only) vs CI service container `postgres:18.7` (authority for RLS). Embedded build 18.6.0-beta.19, UTF8 plus ICU `ar` collation in both.
- ADR-004 (RLS) and ADR-005 (ledger math) remain PROPOSED. No migrations until the owner approves them. This task does not change them.
- ADR-006: email templates are dependency-free TypeScript functions. React Email and MJML were not added.
- Documentation set (2026-12-03): product name Rasad / رصد; app theme light; marketing hero uses the Night Observatory dark scene; stack recommendation is Next.js App Router, Tailwind, React Aria Components, Motion, next-intl.
- No external accounts or secrets in P0 yet. Sentry, Turnstile and Google OAuth stay behind interfaces that are disabled when their env vars are absent. No production email provider is configured.

## Known issues

- Branch protection is not available through the repo token (and likely not on this plan): follow "PR, merge only when CI is green" by discipline.
- TypeScript 7 is not used until typescript-eslint supports it.
- `embedded-postgres` is a beta package from one maintainer without npm provenance (devDependency only).
- Supabase PostgreSQL 18 availability is TO VERIFY (see ADR-002).
- Dependabot PR #4 is open and is not part of this work. Do not rewrite that branch.
- Email catalog Arabic is a seed and needs native-speaker review. The Part 3 reset footnote adds a short "you can ignore this email" clause that the seed omits; the template uses the seed.
- Invite message limit of 500 characters is a local guard, TO VERIFY against the final product limit.
- Digest unsubscribe URL (`/email/unsubscribe`) is a link only. There is no route yet.

## Pending approvals

ADR-004 (RLS design) and ADR-005 (ledger math) stay proposed. T0.3 is blocked until the owner approves both.

## Next step

After T0.9 is green, T0.10.1 design tokens and the contrast gate. Do not start T0.3–T0.8.
