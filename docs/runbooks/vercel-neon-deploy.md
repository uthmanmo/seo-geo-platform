# Runbook: first deploy on Vercel + Neon

Status: **DRAFT, never run.** Written from the code at `main` (after #234) and the hosting research. Nothing here is deployed, no account exists, no value in this page is real. Every `<PLACEHOLDER>` is filled by the owner in the provider's own screen, never in a file or in chat. Hosting is still the owner's decision; this page only says what the first deploy would look like if he picks Vercel (Hobby) and Neon (Free).

Related: `deploy-checklist.md` (host-agnostic variable table), `database-migrations.md`, `rollback.md`, `rotate-secrets.md`, `email-setup.md`, `jobs-config.md`.

## What is in the repo for this

| File                                  | What it is                                                                                                                                                                                                       |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/vercel.json`                | One cron: every Monday 03:00 UTC calls `/api/cron/jobs`. Vercel Hobby allows a daily schedule at most, so weekly fits.                                                                                           |
| `apps/web/app/api/cron/jobs/route.ts` | The scheduled drain. Closed (503) unless `CRON_SECRET` is set and sent as a bearer token. Queues the jobs, then drains the pg-boss queues in batches and stops starting batches at 240 s (function limit 300 s). |
| `scripts/ops/neon-setup.sql`          | One-time roles, extensions and grants for a fresh Neon database. No passwords.                                                                                                                                   |

What the drain does today: expires overdue credit reservations (the job that runs every 5 minutes in the worker, here once per run), and the weekly tracking pass only when `AI_TRACKING_LIMIT` is set. The shipped tracking engine list is empty, so even then nothing calls an AI engine. Audit crawling stays off (`AUDIT_CRAWL_ENABLED=false`), so the audit dispatch, reaper and retention jobs are not part of this drain. `AI_VISIBILITY_LIVE_ENABLED` stays false.

## Steps

### A. Accounts and decisions (owner)

1. Decide hosting. UNVERIFIED: Vercel commercial terms for Hobby and the Neon region still need checking before any deploy.
2. Create the Neon project (PostgreSQL 18 if offered; check the version in the console). Pick the region closest to the Vercel function region.
3. Create the Vercel project later, in step D. Do not connect anything yet.

### B. Database (owner, SQL client)

4. In the Neon console, copy the **direct** (non-pooled) connection string of the default admin role. Keep it in a password manager. Call it `<ADMIN_URL>`.
5. Run `scripts/ops/neon-setup.sql` against it: `psql "<ADMIN_URL>" -f scripts/ops/neon-setup.sql`. Then, in the same psql session type `\password rasad_app` and `\password rasad_owner`, and pick strong passwords (the prompt does not echo them).
6. Build two URLs from the same host and database name (placeholders):
   - `<APP_URL_DB>` = `postgres://rasad_app:<APP_PASSWORD>@<HOST>/<DB>?sslmode=require` → becomes `DATABASE_URL`.
   - `<OWNER_URL_DB>` = `postgres://rasad_owner:<OWNER_PASSWORD>@<DIRECT_HOST>/<DB>?sslmode=require` → becomes `MIGRATE_DATABASE_URL` (direct host, not the pooler: the migration runner takes an advisory lock and the queue install needs a normal session).
     UNVERIFIED: whether pg-boss and the app work through Neon's pooled host. If `/api/readyz` or the drain misbehaves on the pooled host, use the direct host for `DATABASE_URL` too.

### C. Migrations (run from a checkout, not from Vercel)

7. On a machine with the repo, Node 22 and pnpm: `pnpm install --frozen-lockfile`.
8. First run only: `MIGRATE_DATABASE_URL="<ADMIN_URL>" pnpm deploy:prepare` (migrations, then the queue install as `app_owner`). The first run uses the admin URL because migration 0000 creates extensions and roles. Later runs use `<OWNER_URL_DB>`.
9. Confirm it printed `jobs: queues installed` and exit code 0. It prints no URL.

### D. Vercel

10. Import the GitHub repo `uthmanmo/seo-geo-platform`. Set **Root Directory** to `apps/web`. Keep "Include source files outside of the Root Directory" on (the app uses the workspace packages). Framework preset: Next.js.
11. Set the environment variables below for the **Production** environment only. Mark secrets as sensitive.
12. Deploy. Vercel reads `apps/web/vercel.json` and registers the Monday cron.

Environment variables (placeholders only):

| Variable                                                                                                                                                                                                       | Value                                                                                                                   |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                                                                                                                                                                                                     | `production` (Vercel sets it)                                                                                           |
| `DATABASE_URL`                                                                                                                                                                                                 | `<APP_URL_DB>` (the `rasad_app` login)                                                                                  |
| `APP_URL`                                                                                                                                                                                                      | `https://<YOUR_DOMAIN>` (or the `*.vercel.app` URL for the first test)                                                  |
| `AUTH_SECRET`                                                                                                                                                                                                  | `<32+ random characters>`                                                                                               |
| `ENCRYPTION_KEY_CURRENT`                                                                                                                                                                                       | `<base64 of 32 random bytes, not all zero>`                                                                             |
| `CRON_SECRET`                                                                                                                                                                                                  | `<24+ random characters>` (Vercel sends it as the bearer token on cron calls)                                           |
| `EMAIL_PROVIDER`, `EMAIL_SMTP_HOST`, `EMAIL_SMTP_PORT`, `EMAIL_SMTP_SECURITY`, `EMAIL_SMTP_USER`, `EMAIL_SMTP_PASSWORD`, `EMAIL_FROM`                                                                          | `<from your SMTP account>`, see `email-setup.md`. Production refuses to boot without them.                              |
| `LEGAL_PAGES_APPROVED`                                                                                                                                                                                         | leave **unset** until the owner approves the legal text. Public sign-up is closed in production while it is not `true`. |
| `AI_TRACKING_LIMIT`                                                                                                                                                                                            | leave unset (weekly tracking stays off). Set a whole number only when the owner decides.                                |
| `AI_VISIBILITY_LIVE_ENABLED`                                                                                                                                                                                   | leave unset or `false`                                                                                                  |
| `AI_ENGINE_BASE_URL`, `AI_ENGINE_MODEL_STANDARD`, `AI_ENGINE_MODEL_PREMIUM`, `AI_ENGINE_API_KEY`, `AI_ENGINE_MONTHLY_USD_CAP`, `AI_ENGINE_EST_USD_PER_SAMPLE_STANDARD`, `AI_ENGINE_EST_USD_PER_SAMPLE_PREMIUM` | leave **empty**. The key comes from the owner through a vault link, and only when the live flag is flipped.             |
| `AI_ENGINE_KILL_SWITCH`                                                                                                                                                                                        | `true` while anything about the engine is unsettled                                                                     |

Do not set `DATABASE_URL_DIRECT` or `MIGRATE_DATABASE_URL` on Vercel. Those stay with the person running step C.

### E. Check

13. `GET https://<HOST>/api/readyz` returns 200. A 503 with a safe-role message means `DATABASE_URL` is not the `rasad_app` login.
14. `/ar` and `/en` return 200.
15. Without a token, `GET /api/cron/jobs` returns 401 (or 503 if `CRON_SECRET` is missing). With the right bearer token it returns `{"status":"ok", ...}`. Do this once by hand, with the secret typed into your own terminal, not in chat.

### F. First sign-up and plan

16. Public sign-up is closed in production until `LEGAL_PAGES_APPROVED=true`. For the owner's first account, either approve the legal pages (set the variable and redeploy) or sign up on a preview deploy where it is not production. TO DECIDE by the owner.
17. Sign up with the owner's email, verify it, create the workspace, and note its **slug** (the last part of `/w/<slug>`).
18. Set the plan: `MIGRATE_DATABASE_URL="<OWNER_URL_DB>" pnpm workspace:set-plan <slug> agency`. It prints the slug, the old plan and the new plan, and writes an audit row.

### G. Rollback

19. Vercel: promote the previous deployment. Database: migrations are forward-only; follow `rollback.md` (restore into a new empty database from a backup taken before step 8).

## Preview deploy (owner wants to see the site before production)

A Vercel preview has `NODE_ENV=production` but `VERCEL_ENV=preview`, and since #258 the file email
provider is allowed there (production stays SMTP-only). Email is NOT readable on a preview, so:

1. Steps A-D as above, but set the variables for the **Preview** environment and deploy with
   `vercel deploy` (no `--prod`).
2. Create the owner's login directly: `MIGRATE_DATABASE_URL="<OWNER_URL_DB>" pnpm user:create-verified <email> <password> [name]`.
   The user is created verified and can log in immediately; public sign-up stays closed.
3. Then step F18 to set the plan.
4. Limits of the preview: no email at all (password reset, invites and notices do not arrive), no AI
   engine calls (flags off), no audit crawl (flag off), weekly cron only.

## First real run (2026-12-10 preview): findings

- Vercel CLI 68: `vercel deploy` now deploys to **production** by default. A preview deploy needs
  `vercel deploy --yes --environment preview --token "$VERCEL_TOKEN"`.
- The Neon `connection_uri` API returns the **pooler** host even without `pooled=true`. The direct
  host is the same hostname minus `-pooler`. `pnpm deploy:prepare` needs the direct host: the pooler
  rejects the `options=-c role=app_owner` startup parameter with `08P01`.
- The Neon default admin (`neondb_owner`) cannot `SET ROLE app_owner` until it is a member:
  `grant app_owner to neondb_owner;` once, before the first `deploy:prepare`.
- Preview deploys need `EMAIL_PROVIDER=file` (allowed only when `VERCEL_ENV=preview`, see #258) and a
  syntactically valid `EMAIL_FROM`; a verified owner login is created with
  `MIGRATE_DATABASE_URL=<OWNER_URL_DB> pnpm user:create-verified <email> <password> [name]`.
- Vercel deployment protection (SSO) blocks preview URLs until disabled for the project or bypassed.

## Known gaps

- Never run on real accounts. Vercel plan limits and commercial terms, Neon region and PostgreSQL version are UNVERIFIED.
- The drain runs once a week on Hobby. Credit reservation expiry therefore runs weekly there, not every 5 minutes. A paid plan or an external scheduler can call the same route more often (the route is safe to call repeatedly: queued jobs are throttled).
- `createBoss` starts pg-boss's own timers inside the function for the few seconds it runs; no schedules are registered by the drain.
