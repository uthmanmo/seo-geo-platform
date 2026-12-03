# seo-geo-platform

AI-era SEO + GEO platform, Arabic-first. Start with `AGENTS.md`, then `docs/STATE.md`.

## Requirements

- Node 22 (`.nvmrc`)
- pnpm 12.22.0 (`corepack enable`; the `packageManager` field selects it)

## Commands

```sh
pnpm install --frozen-lockfile
pnpm lint        # eslint + prettier --check
pnpm typecheck   # tsc in every workspace via turbo
pnpm format      # prettier --write
pnpm test        # unit tests (vitest) in every workspace
pnpm secret-scan # scan the staged diff for secrets (also runs in pre-commit and CI)
pnpm prepush     # run before every push: secret scan of the staged diff and full history
pnpm db:dev      # embedded PostgreSQL 18 for local development (127.0.0.1:54320, data in ./tmp/pgdata)
pnpm email:preview  # write Arabic and English email samples to ./tmp/mail via FileEmailProvider
```

Set `TURBO_TELEMETRY_DISABLED=1` to turn off Turborepo telemetry.

## Layout

- `packages/core`: env validation (Zod). `packages/providers`: `EmailProvider` interface and `FileEmailProvider` (writes emails to files). `packages/db`: embedded PostgreSQL for dev and database capability checks.
- `apps/web`: placeholder for later P0 tasks
- `docs/`: blueprint, P0 spec, `STATE.md`, `adr/` decision records

## Local environment (no Docker)

1. `cp .env.example .env` (development placeholders only).
2. `pnpm db:dev` starts PostgreSQL and prints `DATABASE_URL=...` (stop with Ctrl-C).
3. `pnpm --filter @seo-geo/core check-env` validates `.env`; the app refuses to boot on a missing or malformed value.
4. Emails are written to `./tmp/mail/*.html` by `FileEmailProvider` instead of being sent. `pnpm email:preview` writes one HTML file and one text file per sample template (Arabic and English). Arabic copy still needs native-speaker review. SPF, DKIM, and DMARC are documented in `docs/runbooks/email-authentication.md` and are not configured.

The embedded database is for development speed. CI uses a `postgres:18.7` service container and is the authority for RLS and database behavior (see `docs/adr/ADR-002-embedded-postgres-capabilities.md`).

## Secret scan marker

`scripts/secret-scan.mjs` skips a single added line only if that same line contains `secret-scan:allow`. It is per line: the marker does not cover other lines in the file, other files, or later commits, and there is no environment variable or flag that turns the scan off (`packages/core/src/secret-scan.test.ts` proves this with secret-like values built at run time). Use it only for documented fake test fixtures.
