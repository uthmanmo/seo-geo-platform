# Security review: T0.11 step 2, auth pages call /api/auth

Scope: `apps/web/components/auth-screen.tsx`, `apps/web/lib/auth-client.ts`, the `(auth)` pages. The pages now POST to `/api/auth/<action>` instead of using the mocks. The server side (origin check, content type, size cap, throttles, cookies) was reviewed in `t0-11-auth-api.md` and is unchanged.

## What the client does

- `postAuth` only accepts five fixed action names, so a page cannot be made to call another path. Test: `../admin` is refused and fetch is not called.
- Same-origin POST with JSON. The server requires `Origin` to equal the app origin, so a browser sends it by itself.
- No token or password is written to the URL, storage, console or logs. The verify and reset tokens come from the path and go in the JSON body only.
- Errors never say which field was wrong. Login shows one message for any 401. Forgot-password shows the same message for any address once the server answers 202. Signup moves to the verify page on 202 whether or not the address already existed.
- Rate-limit replies show the server's `retryAfterSec`; the client does not retry on its own.
- The mock `scenario` query is honoured only when `NODE_ENV` is not `production`. In production the query string cannot change what a form does.
- The submit button is disabled while a request is in flight.

## Negative tests (real)

- Login 401 shows only the neutral message. Login 429 shows the server seconds.
- Verify with a bad token shows the invalid message; a good token shows success.
- Reset with an invalid token shows the expired message and sends exactly `{token, password}`.
- Forgot shows the same sentence for an address that does not exist.
- `postAuth` survives a network failure, an empty body and an unknown action.

## Known gaps (also in STATE.md)

- After login the page goes to `/<locale>`; the workspace picker and the session read in the app layout come next, so no session is read by the UI yet.
- MFA, invite accept and the resend-verification button are still display-only mocks.
- No CAPTCHA token is sent on signup (the handler accepts an optional `botToken`; the provider is not chosen). TO DECIDE.
- Client-side password rules mirror the 12-character minimum, which is TO VERIFY.
- Arabic copy still needs native review.
- The jsdom tests do not run a real browser; no end-to-end test yet (T0.15).
