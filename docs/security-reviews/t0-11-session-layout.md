# Security review: T0.11 step 3, session read in the (app) layout

Scope: `apps/web/lib/session.ts`, `apps/web/app/[locale]/(app)/layout.tsx`, `apps/web/components/logout-button.tsx`.

## Behaviour

- Every page under `(app)` now runs `getSession()` on the server before rendering. No cookie, an unknown or expired token, a revoked or disabled session, or any error while checking (database down included) means "signed out" and ends in a redirect to `/<locale>/login`. The page body is never rendered in that case (test: the layout throws the redirect before `AppFrame`).
- A valid session with an unverified email goes to `/<locale>/verify`.
- Validation uses `AuthService.validateSession`, which hashes the token and checks revoked, disabled, expiry and idle limits (covered in `packages/auth` integration tests).
- No `returnTo` is carried on the redirect, so there is no open-redirect surface. The cost is that a user lands on the default page after login.
- Only `userId` and `emailVerified` leave the session helper. The session id and token are not passed to components.
- Logout posts to `/api/auth/logout` (origin check and cookie clearing are server side, reviewed in `t0-11-auth-api.md`) and then goes to login even when the request fails, so a failed request cannot leave the user thinking they are signed out while the cookie is still valid. This is a known trade-off: on a network failure the cookie stays until it expires.

## Negative tests (real)

- Signed-out visitor: redirect to login, children not rendered.
- Unverified user: redirect to verify.
- Missing or empty cookie never calls the validator; a rejected token and a validator exception both give no session.
- The helper returns only two fields.

## Known gaps (also in STATE.md)

- This is an authentication gate only. Workspace membership and role checks for `/w/[ws]/...` routes are still not enforced in the UI layer (the tenant guard exists in `packages/tenancy`; routes call it in the next step).
- The staff admin pages still use the `?staff=1` fixture; they now need a signed-in user but not a staff role. Real staff check is T0.12.
- Logout-all and a sessions list in settings are not built.
- Layout is now dynamic (reads cookies), so these pages are no longer prerendered. Intended.
- Layout tests mock the session; no browser end-to-end test yet (T0.15).
