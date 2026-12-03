# ADR-004: Multi-tenancy and Row-Level Security design

Status: ACCEPTED (2026-12-03), with the strict auth-table design in section 5 below. Reason for the change: the owner approved both ADRs on WhatsApp on Dec 3 2026 (ADR-005 and ADR-004 content in message wamid.HBgMOTY2NTY3NzY0Njk0FQIAEhgUM0JDRTFDMjJFMDJCMzJFQzg2NzcA, item 5 for the PROPOSED to ACCEPTED change in a separate PR), and in wamid.HBgMOTY2NTY3NzY0Njk0FQIAEhgUM0IzNTFENTMxOTdFOEIzMzZENEEA he asked that both match the implementation (adjust > 0, eight auth functions), T0.3 was implemented to match them (PR #35, merged as 8dd1d83f302e812d41c1d61a24669179b098c636), and the CI PostgreSQL 18.7 container passed the tests that prove each rule (run https://github.com/uthmanmo/seo-geo-platform/actions/runs/47184339259).

Changes from the proposed text: `app_user` has no direct access to `users`, `sessions`, `oauth_accounts` or `email_tokens` at all (no grants, no policies; only `app_owner` has policies on them). All pre-login work goes through eight `SECURITY DEFINER` functions, not about five. The OAuth functions are not written yet and arrive with T0.5.

Sources: docs/p0-spec.md sections 5, 5.2, 9 and 10; docs/00-master.md section 8 (tenant ID on every row, RLS plus application checks, automated cross-tenant tests). Database behavior claims below were proven on embedded PostgreSQL 18.6 (ADR-002); they are re-proven against the `postgres:18.7` CI container, which is the authority.

## Context

A workspace is the tenant. The spec asks for RLS on every tenant table, a non-superuser application role, a transaction-local `app.workspace_id`, and a test that omits the setting and gets zero rows. Three things in the spec need a decision before any SQL is written: how fail-closed the policy is when the setting is missing, which tables are tenant tables, and how login works before any workspace or user is known.

## Decisions

### 1. Three database roles

| Role                   | Purpose                                                                                                    | Limits                                                                                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app_owner`            | Owns all tables, runs migrations only. Used by the migration command, never by the running app or workers. | NOLOGIN in production if the provider allows it, otherwise a login whose connection string exists only in the migration job. Not superuser.              |
| `app_user`             | Runtime role for the web app and the job workers.                                                          | LOGIN, not superuser, `NOBYPASSRLS`, does not own any table, no `CREATE`, no `TRUNCATE`. Only the `SELECT/INSERT/UPDATE/DELETE` grants listed per table. |
| `app_readonly` (later) | Reporting. Not in P0.                                                                                      |                                                                                                                                                          |

Two connection strings: `MIGRATION_DATABASE_URL` (owner) and `DATABASE_URL` (app_user). Env validation rejects them being equal. A startup check in the app fails boot if `current_user` is a superuser, has `rolbypassrls`, or owns any table in `public`.

Proven on embedded PG 18.6 (CI container result recorded in ADR-002): a non-superuser, non-owner role is subject to RLS; with `FORCE ROW LEVEL SECURITY` the table owner is subject too (0 rows without context).

### 2. Two transaction-local settings

- `app.workspace_id`: the active workspace. Set only inside a transaction with `select set_config('app.workspace_id', $1, true)`.
- `app.user_id`: the authenticated user. Used for the few user-scoped tables (memberships "my workspaces", sessions, tokens).

Both are set by one wrapper in `packages/db`: `withTenant({ userId, workspaceId }, fn)`. It opens a transaction, verifies membership and role in application code (`requireMember`), sets the two settings with `is_local = true`, runs `fn`, commits. No other code path may run tenant queries. Session-level `SET` is forbidden (unsafe with pooled connections; a test greps for it). Proven on embedded PG 18.6: the setting reads back as an empty string after commit, so nothing leaks to the next transaction on the same connection.

### 3. Policies fail closed (departure from the spec example)

The spec's example `workspace_id = current_setting('app.workspace_id', true)::uuid` raises `invalid input syntax for type uuid` when the setting is an empty string, which is what a pooled connection returns after a previous transaction used `set_config(..., true)`. An error is safe but noisy, and it makes the "omit the setting, expect zero rows" test fail for the wrong reason. Use:

```sql
using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid)
```

With no setting the comparison is `workspace_id = NULL`, which is never true: zero rows, no error.

Policies are written per command, not `FOR ALL`:

- `SELECT`: `USING (workspace_id = ctx)`
- `INSERT`: `WITH CHECK (workspace_id = ctx)`
- `UPDATE`: `USING` and `WITH CHECK` both `workspace_id = ctx` (a row cannot be moved to another workspace)
- `DELETE`: `USING (workspace_id = ctx)`, only on tables where the app role has a DELETE grant at all

Every tenant table gets `ENABLE` and `FORCE ROW LEVEL SECURITY`.

### 4. Which tables are covered

| Table                                                 | Scope key                     | Policy                                                                                                                                      | App role grants                                |
| ----------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `credit_ledger`                                       | `workspace_id`                | workspace policy                                                                                                                            | SELECT, INSERT only (append-only, see ADR-005) |
| `credit_reservations`                                 | `workspace_id`                | workspace policy                                                                                                                            | SELECT, INSERT, UPDATE                         |
| `audit_log`                                           | `workspace_id` (nullable)     | workspace policy; rows with `workspace_id is null` are not readable by `app_user`                                                           | SELECT, INSERT only                            |
| `memberships`                                         | `workspace_id`, and `user_id` | visible if `workspace_id = ctx` OR `user_id = app.user_id` (so a user can list their own workspaces). Writes only when `workspace_id = ctx` | SELECT, INSERT, UPDATE, DELETE                 |
| `workspaces`                                          | `id`                          | visible if `id = ctx` OR `id` is in the user's memberships; insert allowed for any authenticated user (created_by = app.user_id)            | SELECT, INSERT, UPDATE                         |
| `users`, `oauth_accounts`, `sessions`, `email_tokens` | `user_id`                     | no `app_user` policy; `app_owner` only                                                                                                      | none (functions, section 5)                    |
| `feature_flags`                                       | none (global)                 | no RLS; SELECT only for `app_user`, writes by migration or admin tooling                                                                    | SELECT                                         |
| pg-boss schema                                        | none                          | not under our control; app role gets only what pg-boss needs                                                                                | pg-boss defaults                               |

Rule for the future: any new table with a `workspace_id` column must have RLS enabled and forced. A catalog test enforces it (section 7).

### 5. Login and other work that happens before a user is known

Looking up a user by email, a session by token hash, or an email token by hash cannot run under `app.user_id` because there is no user yet. Decision: these use a small set of `SECURITY DEFINER` functions owned by `app_owner`, each with a fixed `search_path`, taking one argument, returning only the columns needed (implemented in T0.3: `auth_find_user_by_email`, `auth_create_user`, `auth_find_session`, `auth_create_session`, `auth_revoke_session`, `auth_revoke_all_sessions`, `auth_create_email_token`, `auth_consume_email_token`). `app_user` gets `EXECUTE` on them (revoked from `public`) and no direct access to those tables at all. OAuth functions are added in T0.5. This keeps the table-level policy simple and gives one reviewable list of "RLS escape hatches". Every such function is listed in the data dictionary and has a test.

Open question for the owner: accept this design, or leave `users`, `sessions`, `oauth_accounts` and `email_tokens` without RLS in P0 and rely on column-level grants and application code? Recommendation: the function design above; it costs eight small functions. Decided: the function design was accepted, in the strict form.

### 6. Known leak paths and how they are closed

- Views: any view over tenant tables is created `WITH (security_invoker = true)`, otherwise it runs with the owner's rights and bypasses RLS.
- `SECURITY DEFINER` functions: only the auth functions in section 5; a catalog test lists them and fails on any unlisted one.
- Foreign keys and unique constraints are checked without RLS. `unique (workspace_id, idempotency_key)` is workspace-scoped, so it leaks nothing. `workspaces.slug` and `users.email` are globally unique, so signup can reveal that a slug or email exists. Accepted: that is inherent to unique names, and signup must not reveal email existence anyway (anti-enumeration is an auth requirement).
- Aggregates, `COUNT(*)`, and `EXPLAIN` output obey RLS because they run as `app_user`.
- Internal admin and impersonation: not in P0 data access. When added, it uses a separate non-bypass role and an explicit audited context, decided in its own ADR. Impersonation sets the same two settings and writes an audit row.
- Background jobs: the payload carries `workspaceId` and `userId` (or a system actor), the handler calls `withTenant`. A job without a workspace cannot read tenant tables.

### 7. Tests (all against the CI container, as `app_user`)

1. Catalog test: every table in `public` that has a `workspace_id` column has `relrowsecurity` and `relforcerowsecurity` true and at least one policy for each command the app role is granted.
2. Role test: `app_user` is not superuser, is not `bypassrls`, owns no table, cannot `CREATE`, cannot `TRUNCATE` ledger or audit tables.
3. No context: zero rows on every tenant table, no error, including after a previous transaction set the context on the same pooled connection.
4. Positive: with the right context, own rows are visible and insertable.
5. Negative: workspace A context cannot read, insert, update or delete workspace B rows. Cross-workspace insert fails on `WITH CHECK`. Update affecting B rows touches 0 rows. Moving a row to another workspace fails.
6. Membership guard: `requireMember` rejects a user who is not a member before any settings are set; a missing-guard lint or test flags tenant routes that do not call it.
7. Views and functions: security_invoker check on views; the `SECURITY DEFINER` allow-list test.
8. Same suite is run twice in CI: once on the embedded cluster (fast, dev) and once on `postgres:18.7`. Only the second blocks merge.

## Provider notes (to verify before choosing hosting)

- Neon: roles created through its console/API are non-superuser; whether the default owner role has `BYPASSRLS`, and whether we can create `app_owner`/`app_user` with the attributes above, is TO VERIFY from official docs.
- Supabase: platform roles carry their own RLS-related attributes; running our own `app_user` against a Supabase database is TO VERIFY. See ADR-002 for supported PostgreSQL majors.
- Pooling: `set_config(..., true)` inside a transaction works with transaction-mode poolers; no session state is used.

## Consequences

- RLS is the second wall behind `requireMember`, not a replacement. Both must exist.
- The policy form differs from the spec example (adds `nullif`); update the spec text when approved.
- A few `SECURITY DEFINER` functions are the only way around RLS and are listed and tested.
- Adding a tenant table without RLS fails CI.
