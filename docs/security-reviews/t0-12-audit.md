# Security review: user-level audit rows (T0.12 part 3)

Scope: migration `0009_audit_user_events.sql` (profile change and session revoke). Reviewer: the author, not independent.

## What it adds

- `auth_update_profile` and `auth_revoke_session_by_id` (same signatures, same EXECUTE grants for `app_user` only, same fixed `search_path`) now also insert an `audit_log` row in the same statement as the change. The row is written only when the change happened, so both happen or neither does.
- Rows have a null `workspace_id` (the events belong to a user). `app_user` still cannot read or write such rows: the policies from 0002 are unchanged. A new INSERT-only policy lets `app_owner` (the definer functions' owner) write them. No new function and no new grant, so the definer function count stays 28.
- Actions: `profile.update` (meta: new locale and numbering system) and `session.revoke` (target: the session id). The display name is never stored in the row.
- The actor is the user id the function is given. The web layer takes it from the session, never from form data (part 2 tests cover that).

## Negative tests (real PostgreSQL, app_user)

- A revoke by the wrong owner, and a profile update for an unknown user, write no row.
- `app_user` cannot read the null-workspace rows and cannot insert one directly (42501).
- The rows read back through the admin connection match exactly, and the display name does not appear in them.

## Known gaps

- Login, logout, password change and password reset are not audited yet (the spec says all auth events). They go through other functions and need their own change.
- Nobody can read user-level rows yet: no staff or user-facing view (admin audit page is against fixtures).
- `ip_hash` is not filled for these rows (the definer functions do not receive it).
