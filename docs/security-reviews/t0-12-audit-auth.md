# Security review: auth audit rows (T0.12 part 4)

Scope: migration `0010_audit_auth_events.sql`. Reviewer: the author, not independent.

## What it adds

`auth_create_session`, `auth_revoke_session`, `auth_revoke_all_sessions` and `auth_set_password` now also insert an `audit_log` row in the same statement as the change (same pattern as 0009). Signatures, owner, fixed `search_path` and EXECUTE grants are unchanged, so the definer function count stays 28. No new policy or grant.

| Action                                       | Written when                           | Target     | Notes                                                        |
| -------------------------------------------- | -------------------------------------- | ---------- | ------------------------------------------------------------ |
| `auth.login`                                 | a session is created                   | session id | keeps the keyed `ip_hash` the function already receives      |
| `auth.logout`                                | a live session is revoked by its token | session id | actor is the session's user                                  |
| `auth.logout_all`                            | at least one session was revoked       | user id    | meta: count revoked (also used by reset and OAuth take-over) |
| `auth.password_set` / `auth.password_remove` | the password hash changed              | user id    | covers change and reset; null hash is the OAuth take-over    |

Rows have a null `workspace_id`, so `app_user` can neither read nor write them (0002 policies). The 0009 owner-only INSERT policy covers the writes.

## Negative tests (real PostgreSQL, app_user)

- No row when nothing changed: unknown token, unknown user, an already-revoked token, a user with no live sessions.
- `app_user` cannot read these rows and cannot insert one directly (42501).
- The stored rows never contain the password hash or the session token hash (checked on the serialized rows). Only the first-login `ip_hash` is stored.
- Through the auth service: a real login and logout write exactly `auth.login` then `auth.logout`, and the password does not appear.

## Known gaps

- Failed logins, sign-up, email verification, reset requests and OAuth linking are not audited.
- No staff or user-facing view reads user-level rows yet.
- The audit table has no retention or cleanup job (deleting data needs Othman's decision).
