# Data dictionary (P0 schema)

Source of truth is the SQL in `packages/db/migrations` (0000 to 0009). `packages/db/src/schema.ts` mirrors it and a test compares the two. Types are PostgreSQL types. "RLS" means row level security is enabled and forced.

Roles: `app_owner` owns tables and runs migrations. `app_user` is the runtime role. Both are NOLOGIN in migrations; production logins are TO DECIDE.

| Table               | Purpose                         | Key columns                                                                                                                                                         | Access for app_user                                                                                               | RLS |
| ------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | --- |
| users               | One row per person              | id uuid, email citext unique, email_verified_at, password_hash (null for OAuth only), display_name, locale (ar or en), numbering_system (latn or arab), is_disabled | None directly; definer functions only                                                                             | Yes |
| oauth_accounts      | Linked sign-in providers        | user_id, provider, provider_account_id (unique together)                                                                                                            | None directly                                                                                                     | Yes |
| sessions            | Server-side sessions            | id, user_id, token_hash (SHA-256 of the cookie token, unique), user_agent, ip_hash (HMAC with AUTH_SECRET), created_at, last_seen_at, expires_at, revoked_at        | None directly                                                                                                     | Yes |
| email_tokens        | Verify, reset and invite tokens | purpose, email, token_hash (unique), workspace_id and role (invites), expires_at, used_at                                                                           | None directly                                                                                                     | Yes |
| workspaces          | A tenant                        | id, name, slug (unique), created_by                                                                                                                                 | Rows of workspaces the user belongs to                                                                            | Yes |
| memberships         | User in workspace with a role   | (workspace_id, user_id), role (viewer, member, admin, owner)                                                                                                        | Own rows and rows of the active workspace                                                                         | Yes |
| credit_ledger       | Append-only credit movements    | workspace_id, kind, amount bigint, reservation_id, idempotency_key (unique per workspace), reason, meta jsonb                                                       | Select and insert for the active workspace; update, delete, truncate refused by trigger                           | Yes |
| credit_reservations | Holds on credits                | workspace_id, amount bigint, status, expires_at, finalized_at                                                                                                       | Active workspace                                                                                                  | Yes |
| audit_log           | Who did what                    | id (identity), workspace_id (null for user-level events), actor_user_id, action, target_type, target_id, ip_hash, meta jsonb                                        | Active workspace rows only; null-workspace rows are written by definer functions and are not readable by app_user | Yes |
| feature_flags       | Rollout switches                | key, enabled, rollout_percent, workspace_allowlist uuid[]                                                                                                           | Select only; global, not per tenant                                                                               | No  |
| rate_limits         | Fixed-window counters           | key, window_start, hits                                                                                                                                             | None; only `rate_limit_hit()`                                                                                     | Yes |

Also: `migrations_meta.schema_migrations` (file name and checksum) and the `pgboss` schema from 0006 (queue, owned by `app_owner`).

## Personal data

Email (users, email_tokens), display name, user agent and an HMAC of the IP (sessions, audit_log). No raw IP is stored. Passwords are stored only as hashes. The audit row for a profile update records the new locale and numbering system, never the name. Retention periods and data export or deletion procedures are TO DECIDE (product and legal).

## Money-like data

Credits are whole units stored as `bigint`, with no decimals, floats or rounding (ADR-005). Credits are display-only in P0.
