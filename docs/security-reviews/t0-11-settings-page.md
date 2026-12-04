# Security review: settings page (step 5c-2b)

Scope: `apps/web/app/[locale]/(app)/w/[ws]/settings/{page,actions}.tsx`, `lib/settings-data.ts`, `components/profile-form.tsx`, the digits preference on the today and credits pages. Reviewer: the author, not independent. Builds on `t0-11-settings.md` (service layer) and `t0-11-settings-db.md`.

## Flow

- The page and both server actions first call `getWorkspaceContext(ws)`: no session or no membership is a 404 before anything else runs.
- Profile save and session revoke call the service with the session cookie value. The user id is never in the form or the URL.
- Revoke form carries only a session id. The service checks the UUID shape, and the database function checks the session belongs to the user.
- The current session has no revoke button, so the page cannot sign you out by accident. A forged post for it would still only end the caller's own session.
- Digits preference is read with the cookie. Any failure shows Western digits, never an error or someone else's setting.

## Negative tests

- Page: 404 for a workspace the user is not in; error text and no form when settings cannot be read; revoke button only on other sessions.
- Actions: neither action reaches the service for a workspace the user is not in. Save passes only the three form fields. Revoke passes only the session id.
- Service level (earlier PR): other user's session, bad ids, bad names, body naming another user.

## Output handling

User agent and display name are rendered as React text, never as HTML. Dates are formatted with `Intl` using the user's digits.

## Known gaps

- Members list and role changes are not in this step.
- "Sign out of all other sessions" is not built (label exists in the catalog).
- No audit rows, no rate limit on these actions (T0.12). Server actions rely on Next's origin check for CSRF.
- A language change redirects to the other locale URL; the locale cookie is not updated yet.
- Arabic copy needs native review.
