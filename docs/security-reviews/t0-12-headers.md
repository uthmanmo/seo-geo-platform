# Security review: security headers and CSP (T0.12 part 1)

Scope: `apps/web/middleware.ts`, `lib/security-headers.ts`, `connection()` in `app/[locale]/layout.tsx`. Reviewer: the author, not independent.

## What it does

Every response, including locale redirects, carries:

- `Content-Security-Policy` with a new nonce per request: `script-src 'self' 'nonce-…' 'strict-dynamic'` (no unsafe-inline, no unsafe-eval in production), `default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`, `upgrade-insecure-requests`.
- `Strict-Transport-Security` (2 years, includeSubDomains, no preload) in production only.
- `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera, microphone, geolocation, payment, usb off), `Cross-Origin-Opener-Policy: same-origin`, `X-Frame-Options: DENY`.

The nonce comes from Web Crypto (16 random bytes). The CSP and nonce handed to the page are set in middleware from our own values; a client-sent `content-security-policy` or `x-nonce` header is overwritten.

Pages must render per request or their scripts carry no nonce and are blocked. The locale layout calls `connection()`, so every page is dynamic (the build output shows no static page except `/_not-found`).

## Evidence

- Unit tests: policy text, no unsafe-inline or unsafe-eval in production script-src, nonce differs per request, headers on a normal response and on a redirect, forged request headers do not reach the response or the page.
- `scripts/check-locale-html.mjs` (part of `pnpm build`, so CI) now starts the built app, fetches `/ar` and `/en`, and fails unless lang and dir are right, every header is present, script-src has no unsafe code, every `<script>` carries the nonce from that response's CSP, and two requests get different nonces.
- Real server check (`next build`, `next start`, curl): `/en/login` returned all headers; 17 of 17 `<script>` tags carried the nonce from that response's CSP; `/` redirect (302) carried the headers.

## Known gaps

- `style-src` allows `'unsafe-inline'` (framework style attributes). Scripts are the strict part. TO DECIDE: nonce-based styles later.
- No CSP reporting endpoint yet (needs a report route and rate limit).
- No browser run: the Playwright E2E (T0.15) should assert no CSP console errors in both languages. UNVERIFIED until then.
- HSTS preload is not set on purpose (hard to undo; TO DECIDE with the domain).
- Static files under `/_next/static` are excluded from middleware by the matcher and carry no policy headers; they are scripts and fonts, not documents.
- Rate limiting and audit rows for profile and session changes are the next T0.12 parts.
