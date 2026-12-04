# Security review: settings methods in the auth service (step 5c-2a)

Scope: `packages/auth/src/{store,pg-store,service,index}.ts` and `settings.integration.test.ts`. Reviewer: the author, not independent. No HTTP route and no UI in this step.

## What it adds

- `AuthService.getPreferences`, `updateProfile`, `listSessions`, `revokeSessionById`. Each takes the session cookie value, never a user id. The service validates the session and uses the user id from it.
- `PgAuthStore` calls the five definer functions from migration 0007 (`docs/security-reviews/t0-11-settings-db.md`). No new SQL, no new table access.

## Trust model

The caller cannot name a user. A body field `userId` is ignored. Unauthenticated or dead tokens get `unauthenticated` or `null`/`false`. This closes the gap noted in the migration review: the database functions trust the user id parameter, and this layer is the only place that supplies it, from the validated session.

## Validation

- Name: trimmed, 1 to 100 characters, must be a string. Locale: `ar` or `en`. Digits: `latn` or `arab`. Anything else returns `validation` with the field name and changes nothing.
- Session id for revoke: must match a UUID pattern before it reaches the database.
- A session that is not yours and one that does not exist both give `false`.

## Negative tests (real PostgreSQL, app_user pool)

- Empty, blank, 101-character, non-string names; bad locale; bad digits; non-object input. State unchanged after each.
- Junk token, logged-out token: no read, no write.
- Body naming another user's id: only the cookie's user changes.
- Revoke another user's session: false, the other session stays valid. Random UUID, non-UUID strings, wrong types: false.
- Revoke one of your own other sessions: that one dies, the current one lives.
- Session list has no hash fields; expired sessions are not listed.

## Known gaps

- No audit row for profile or session changes (T0.12).
- No rate limit on these methods beyond the session requirement (T0.12).
- Revoking an own session that has already expired returns true (it only marks a dead row). Harmless.
- Changing the profile locale does not yet change the locale cookie; the UI step handles that.
- Display name is stored as typed. Render as text only.
