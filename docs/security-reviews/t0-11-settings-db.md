# Security review: migration 0007 (settings: profile, sessions, member names)

Scope: `packages/db/migrations/0007_settings_profile_sessions_members.sql`, the Drizzle column, and the tests in `packages/db/src/schema.integration.test.ts`. Reviewer: the author, not independent.

## What it adds

- `users.numbering_system` (`latn` or `arab`, default `latn`), with a CHECK constraint.
- Five SECURITY DEFINER functions, owned by `app_owner`, fixed `search_path`, EXECUTE for `app_user` only (the catalog test now lists them, 27 definer functions in total):
  - `auth_get_preferences(user)`: name, locale, digits. Disabled users return nothing.
  - `auth_update_profile(user, name, locale, digits)`: updates one user row, false if none.
  - `auth_list_sessions(user)`: active sessions only. Returns id, user agent, created, last seen, expires. It does not return the token hash or the ip hash.
  - `auth_revoke_session_by_id(user, session)`: revokes only if the session belongs to that user. A session of another user and a missing session both give false.
  - `workspace_member_names(workspace)`: display names of the members. It reads `app.user_id` itself and raises `42501` unless that user is a member of the workspace, or when no user is set. No email is returned.

## Trust model

The first four take the user id as a parameter, like every other `auth_*` function. They are only as safe as the caller passing the session's user id. The web layer takes that id from the validated session and never from a request. `workspace_member_names` does not trust its caller: it checks membership inside the function.

## Negative tests (real, on PostgreSQL as app_user)

- Session list excludes revoked sessions and other users' sessions, and the column set has no hash fields.
- Revoking another user's session and a random id both return false; the other user's session stays active; the owner can revoke their own.
- Bad locale or bad digit value is refused by the table CHECK (23514); an unknown user returns false; one user's update does not change another's.
- Member names: refused for a workspace the caller is not in, and refused with no user context.
- Direct `select` on `users` and `sessions` is still refused (existing auth-table tests).

## Known gaps

- No audit row for a profile change or a session revoke yet (audit log writes are T0.12).
- `auth_update_profile` does not validate the name length; the web layer must (1 to 100 characters, as signup).
- Session user agent is shown as stored; the UI must render it as text only.
- Test suite ran on embedded PostgreSQL 18.6 locally; the PostgreSQL 18.7 container in CI is the authority.
