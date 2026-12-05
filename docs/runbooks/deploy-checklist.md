# Deploy checklist (host-agnostic)

Status: written from the code at `main`. Nothing here has been run on a real host. The backup and restore round trip is run in CI on every PR (the restore drill, pg_dump and pg_restore from the pinned postgres 18.7 image), but not on a real host. The image is built and started in CI by `scripts/e2e-docker.ts` (see docs/STATE.md, Z0.8 for its status), not on a real host. TLS to a real SMTP server has never been tried, and hosting is not chosen (TO DECIDE). The first real deploy is the test of this page. Background: `deploy.md`, `restore.md`, `rollback.md`, `rotate-secrets.md`, `email-setup.md`.

## 0. Before anything (owner decisions, nothing the code can do)

- [ ] Hosting provider and a PostgreSQL 18 database with the `citext`, `pg_trgm`, `pgcrypto` and `uuid-ossp` extensions and ICU locale support. TO DECIDE.
- [ ] A domain with HTTPS, and `APP_URL` set to it.
- [ ] An SMTP account (see `email-setup.md`) and a sender address on a domain with SPF, DKIM and DMARC (`email-authentication.md`). TO DECIDE.
- [ ] A container registry, or a host that builds the `Dockerfile`. TO DECIDE.
- [ ] Database logins created outside the repository (see step 2).

## 1. Environment variables

Set these in the host's secret store, never in the image or the repository. The app refuses to boot on a missing or malformed value, and the error names the variable, never the value.

| Variable                                                                       | Needed by                       | Required               | Notes                                                                                                                                    |
| ------------------------------------------------------------------------------ | ------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                                                                     | web, worker                     | yes                    | `production`. Production refuses the file email provider, plain SMTP and an all-zero encryption key.                                     |
| `DATABASE_URL`                                                                 | web, worker                     | yes                    | The `app_user` login. Not a superuser, no BYPASSRLS, not a member of `app_owner` (`/api/readyz` returns 503 otherwise).                  |
| `MIGRATE_DATABASE_URL`                                                         | release only                    | yes                    | Owner-capable login. Give it to the release job only, never to web or worker.                                                            |
| `DATABASE_URL_DIRECT`                                                          | none in production              | no                     | Defaults to `DATABASE_URL`. Do not set it on web or worker. The release step falls back to it only if `MIGRATE_DATABASE_URL` is missing. |
| `APP_URL`                                                                      | web, worker                     | yes                    | Public https URL.                                                                                                                        |
| `AUTH_SECRET`                                                                  | web, worker                     | yes                    | 32+ characters. Generate with a password manager.                                                                                        |
| `ENCRYPTION_KEY_CURRENT`                                                       | web, worker                     | yes                    | Base64 of exactly 32 random bytes. Not the all-zero development key.                                                                     |
| `ENCRYPTION_KEY_PREVIOUS`                                                      | web, worker                     | only during a rotation | Same format. See `rotate-secrets.md`.                                                                                                    |
| `EMAIL_PROVIDER`                                                               | web, worker                     | yes                    | `smtp` in production.                                                                                                                    |
| `EMAIL_SMTP_HOST`, `EMAIL_SMTP_PORT`, `EMAIL_SMTP_SECURITY`                    | web, worker                     | yes with smtp          | Security is `tls` (port 465) or `starttls` (port 587). `none` is refused in production.                                                  |
| `EMAIL_SMTP_USER`, `EMAIL_SMTP_PASSWORD`                                       | web, worker                     | set both or neither    | Secret.                                                                                                                                  |
| `EMAIL_FROM`                                                                   | web, worker                     | yes                    | A valid email address. It has no default.                                                                                                |
| `LOG_LEVEL`                                                                    | web, worker                     | no                     | Default `info`.                                                                                                                          |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                                     | web                             | no                     | Set both or neither. Off when empty. Needs a Google OAuth app (an external account, TO DECIDE).                                          |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET`                                       | web                             | no                     | Set both or neither. Off when empty.                                                                                                     |
| `SENTRY_DSN`                                                                   | web, worker                     | no                     | http(s) URL. Off when empty. Sentry is not a dependency yet.                                                                             |
| `TRIAL_*`                                                                      | web                             | no                     | Optional overrides of `packages/config/trial.defaults.json`. Leave empty to keep the defaults.                                           |
| `LEDGER_*`                                                                     | web                             | no                     | Optional overrides of `packages/config/ledger.defaults.json`.                                                                            |
| `PORT`, `HOSTNAME`                                                             | web                             | no                     | Container defaults: 3000 and 0.0.0.0.                                                                                                    |
| `BACKUP_DATABASE_URL`, `BACKUP_DIR`, `RESTORE_DATABASE_URL`, `RESTORE_CONFIRM` | backup and restore scripts only | no                     | See `restore.md`.                                                                                                                        |

## 2. Database logins (one time, typed in a SQL client by the owner)

The migrations create the roles `app_owner` and `app_user` as NOLOGIN. Give them logins outside the repository, for example `alter role app_user login password '...'` typed in the client, so no password ever lands in a file or in history. Then:

- `DATABASE_URL` uses the `app_user` login.
- `MIGRATE_DATABASE_URL`: the first migration run needs a login that can create roles and extensions (an admin login). After that, a login that can `SET ROLE app_owner` is enough. TO VERIFY on the real host: which login the host's database offers for the first run.

## 3. Each deploy, in order

1. CI is green on the commit and `main` is that commit.
2. Build the image: `docker build -t rasad .` (or the host's build). UNVERIFIED until the first build.
3. Back up the database before any migration: `BACKUP_DATABASE_URL=... BACKUP_DIR=... bash scripts/ops/backup.sh` (needs `pg_dump` 18). Keep the printed path.
4. Run the release step once, with `MIGRATE_DATABASE_URL` set: container command `release` (runs `pnpm deploy:prepare`: migrations, then the queue install as `app_owner`). Both are safe to repeat. Stop the deploy if it fails.
5. Start or replace the web process (command `web`) and the worker (command `worker`). Both read `DATABASE_URL` and the other variables above.
6. Wait for `GET /api/readyz` to return 200. Use `/api/healthz` for restarts and `/api/readyz` for traffic routing.
7. Check `/ar` and `/en` return 200 with `lang` and `dir` set, then sign up with a test account and confirm the verification email arrives (`pnpm email:test-send` can check the SMTP settings first).
8. If anything fails, follow `rollback.md` (migrations are forward-only: fix forward or restore the backup from step 3 into a new empty database with `scripts/ops/restore.sh`).

## 4. Known gaps at this commit

- The image has not been built; the HEALTHCHECK has not run.
- The release step and the scripts have never run against a real host.
- SMTP TLS, STARTTLS and AUTH have not been tested against a real server.
- Login and password-reset throttling is in memory (per process), so it resets on restart and is not shared between instances.
- No backup schedule, retention, storage or encryption (TO DECIDE).
- `rate_limits` cleanup and audit retention are deferred by the owner; nothing deletes data.
- Failed-login, sign-up, verification, reset and OAuth events have no audit rows.
- pg-boss errors are swallowed instead of reaching the redacting logger.
- Arabic copy needs native review. MFA, invite accept and resend verification are mocks.
