# Runbook: deploy

Status: **a reviewer cannot deploy from these docs alone yet.** The blockers are listed first so nobody finds them at 2 a.m. No hosting provider, domain or registry has been chosen (TO DECIDE), so this runbook describes what the app needs, not where to run it.

## Blockers (state at commit 32c514f)

1. ~~No production email provider~~ Added: SMTP adapter, driven by `EMAIL_PROVIDER=smtp` and `EMAIL_SMTP_*` (see `email-setup.md`). `NODE_ENV=production` still refuses to boot until those are set, which is intended. It has never sent a real message: the first real send is the proof, with `pnpm email:test-send`.
2. ~~No migration runner~~ Added: `pnpm --filter @seo-geo/db db:migrate` (see below). It has only been run against throwaway databases, never against a real host.
3. ~~No Dockerfile~~ Added: `Dockerfile` (one image, commands `web`, `worker`, `release`). The image has never been built (no Docker in the dev sandbox): the first build on a real host is the test. Hosting is still TO DECIDE.
4. Database logins: `app_owner` and `app_user` are NOLOGIN. Production logins and passwords must be created outside the repository (`alter role ... login password ...`, typed in the client).
5. Preview and staging deploys are not built (need a hosting account).
6. ~~Nothing calls `installQueues`~~ Added: `pnpm --filter @seo-geo/jobs jobs:install`, run by `pnpm deploy:prepare` (the container command `release`) right after the migrations. It runs as `app_owner`, is safe to repeat, and never prints the URL.

The exact environment variable table and the ordered deploy steps are in `deploy-checklist.md`. This page keeps the background and the blocker history.

## What the app needs

- Node 22 (`.nvmrc`), pnpm 12.22.0 through corepack, PostgreSQL 18 with the `citext`, `pg_trgm`, `pgcrypto` and `uuid-ossp` extensions available and ICU locale support. CI uses `postgres:18.7`.
- Environment (validated at boot; errors list names, never values): `DATABASE_URL` (the `app_user` login, so row level security applies; in production `/api/readyz` returns 503 if the login is a superuser, has BYPASSRLS or is a member of `app_owner`), `DATABASE_URL_DIRECT` (optional, defaults to `DATABASE_URL`), `APP_URL`, `AUTH_SECRET` (32+ characters), `ENCRYPTION_KEY_CURRENT` (base64, 32 bytes, not all zero in production), `ENCRYPTION_KEY_PREVIOUS` (optional), `EMAIL_FROM`, `EMAIL_PROVIDER`, `LOG_LEVEL` (the web logger reads debug, warn or error and uses info otherwise), optional Google, Turnstile and Sentry values (Google and Turnstile need both halves).
- Health: `GET /api/healthz` (process up, no database) and `GET /api/readyz` (503 when the database cannot answer `select 1` within 2 seconds). Use readyz for traffic routing and healthz for restarts.

## Steps once the blockers are closed

1. Check CI is green on the commit and `main` is that commit.
2. Build: `pnpm install --frozen-lockfile && pnpm build`.
3. Back up the database (see `restore.md`) before any migration.
4. Apply migrations: `MIGRATE_DATABASE_URL=<owner login URL> pnpm --filter @seo-geo/db db:migrate`, from a checkout or CI image that has the dev tooling (not from the standalone bundle). The first run needs a login that can create roles and extensions; later runs `SET ROLE app_owner`. It reads only `MIGRATE_DATABASE_URL` or `DATABASE_URL_DIRECT`, never `DATABASE_URL`, and never prints the URL. Forward-only: never edit an applied file (`database-migrations.md`).
5. Start the new version with the environment above. Wait for `/api/readyz` to return 200.
6. Check `/ar` and `/en` return 200 with `lang` and `dir` set, and sign in with a test account.
7. If anything fails, follow `rollback.md`.
