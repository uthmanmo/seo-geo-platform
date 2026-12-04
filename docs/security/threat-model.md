# Threat model: P0 surface (STRIDE)

Status: written by the author from the code at commit 32c514f (after T0.14 part 1). Not independently reviewed. Statements marked TO VERIFY were not tested in a deployed environment (none exists yet).

## Scope and assets

In scope: the web app (`apps/web`), the auth, tenancy, credits and rate-limit code, and the PostgreSQL schema with its roles. Out of scope until built: payments, the search and AI provider adapters, email delivery (the only provider is a file writer for development), the admin staff area (fixtures only), Sentry, hosting.

Assets, most sensitive first: user credentials (password hashes, session tokens, email tokens); workspace data and the credit ledger (money-like); audit rows; user email addresses and display names; server secrets (`AUTH_SECRET`, encryption keys, database passwords).

## Trust boundaries

1. Browser to web app: untrusted input. Cookies carry only an opaque session token.
2. Web app to PostgreSQL: the app connects as `app_user` (no bypass of row level security, no table rights on auth tables). Schema changes run as `app_owner`. `DATABASE_URL` must be an `app_user` login. In production `/api/readyz` fails (503) when the login is a superuser, has BYPASSRLS or is a member of `app_owner`; it is checked on each readiness call, not at boot, and not in development.
3. Tenant to tenant: separated by RLS on `app.workspace_id` and `app.user_id`, set per transaction.
4. Web app to outside services: none are called today.

## STRIDE

| Threat | Where | Control in place | Test or evidence | Gap |
| --- | --- | --- | --- | --- |
| Spoofing: guess or steal a session | session cookie | Random token, only its SHA-256 stored; revoke, expiry, disabled-user check; revoke one's own session by id | auth tests (83), `schema.integration.test.ts` session cases | No MFA yet (mock). Cookie flags TO VERIFY over HTTPS on a real host |
| Spoofing: password guessing | login, reset | In-memory throttle per process; argon2 password hashing | auth throttle tests | Throttle is per process and lost on restart (open item); Turnstile is not wired |
| Spoofing: account takeover through email | verify and reset tokens | Single-use, expiring, hashed tokens; same answer for known and unknown email | auth tests | Email sending is a mock, so the real delivery path is unreviewed |
| Tampering: edit another tenant's rows | all tenant tables | RLS enabled and forced; policies on workspace id; role changes and member removal check the actor's role inside the database | `schema.integration.test.ts`, tenancy tests (37) | New tables must repeat the pattern; migration lint does not check it |
| Tampering: change the credit ledger | `credit_ledger` | Append-only trigger (no update, delete, truncate); idempotency key unique per workspace; reservation state checks | credits tests (25), ledger integration tests | Balance is display-only until payments exist |
| Tampering: change an applied migration | `packages/db/migrations` | Checksum check in the runner; migration lint (immutable files, destructive statements need a reason) | `migration-lint.test.ts` | The range check is not live in CI (needs the `workflow` scope, `docs/ci-pending-workflow.md`) |
| Repudiation: deny an action | audit log | Rows for workspace create, role change, member remove, invites, profile update and session revoke, written in the same statement as the change | integration tests read rows back | Login, logout, password change and reset are not audited yet; nobody can read user-level rows yet |
| Information disclosure: secrets in logs or errors | logs, error pages | Logger redacts by key name and by value shape; env errors list names, never values; readyz returns a fixed body | `log.test.ts`, `health.test.ts`, env tests | Deny-list redaction: a secret under an innocent key name is only caught by shape. The logger is not yet wired into services |
| Information disclosure: cross-tenant read | all tenant tables, member names | RLS; `workspace_member_names` checks membership inside the function; no email returned | integration tests | None known |
| Information disclosure: XSS and clickjacking | pages | Nonce CSP with `strict-dynamic`, no unsafe script, `frame-ancestors 'none'`, HSTS, nosniff, referrer and permissions policies; every script carries the nonce | `check-locale-html.mjs` in the build, header tests | `style-src` still allows unsafe-inline; no CSP report endpoint; no browser run yet (T0.15 E2E) |
| Denial of service: request floods | write actions | Postgres counters per user for workspace create, profile save, session revoke, role change and remove; fail closed | rate-limit tests including 20 parallel callers | Login and reset use the in-memory throttle; reads, invites and readyz have no limit; no edge or proxy limit; old counter rows are never cleaned |
| Denial of service: database exhaustion | pool | One shared pool, max 10; readyz has a 2 s limit | health tests | Pool size not tuned; TO VERIFY under load |
| Elevation of privilege: a member makes themselves owner | memberships | Role rules in the database: only owner and admin manage members, an admin cannot touch or create owners, the last owner is protected | tenancy tests | None known |
| Elevation of privilege: definer functions | 28 SECURITY DEFINER functions | Fixed `search_path`, schema-qualified names, EXECUTE for `app_user` only, narrow inputs, tests that `app_user` cannot touch the tables directly | `schema.integration.test.ts` function list and negative tests | Each new function needs the same review; the list in the test must be updated |
| Supply chain | dependencies | Exact pins, nothing under 14 days old, lockfile, secret scan in CI, `pnpm audit` run by hand | CI secret scan | `pnpm audit` is not in CI yet; 1 moderate advisory (esbuild via drizzle-kit, dev only) |

## Not covered

Payments, webhooks, provider keys, file upload, the public API, MCP and AI integrations, admin impersonation, backups and their encryption, network and host hardening. Each needs its own model when built. Hosting, backup schedule and retention are TO DECIDE.
