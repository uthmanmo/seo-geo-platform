# Security review: T0.11 step 1, auth API mount

Scope: `apps/web/app/api/auth/[action]/route.ts`, `apps/web/lib/auth-route.ts`, `apps/web/lib/auth-service.ts`, the locale redirect change. The auth logic itself was reviewed in `t0-5.md` and is not changed. Reviewer: the author, not independent.

| Threat                                        | Control                                                                                            | Evidence (test)                                                                   |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Unknown or inherited action name reaches code | Actions come from a `Map`; anything else is a 404 and no handler runs                              | `auth-route.test.ts`: "constructor", "**proto**", "toString", empty name give 404 |
| Locale redirect breaks or leaks API calls     | `/api/*` is never redirected, so the Origin and cookie checks in the handlers see the real request | `locale-redirect.test.ts`: API paths are not redirected                           |
| CSRF, content type, body size, method         | Unchanged handler guards (POST only, Origin must equal APP_URL, JSON only, 16 KiB cap)             | `packages/auth/src/http.integration.test.ts` (T0.5)                               |
| Open database connection at build time        | The service is built lazily on the first request, never during build or prerender                  | `pnpm build` passes with no database                                              |
| Insecure cookie in production                 | `__Host-` Secure cookie when APP_URL is https; plain name only for http development                | code review, `createAuthConfig` guard (T0.5)                                      |
| Secrets in logs                               | The route logs nothing                                                                             | code review                                                                       |

## Three weakest design points

1. **Client address comes from `x-forwarded-for`, first entry.** A client can set it directly if no proxy overwrites it, which weakens the per-IP throttle. Handled: documented. Open: deployment must set the trusted header (T0.12, T0.14).
2. **Throttle store is in memory.** Limits reset on restart and do not span instances. Open: shared store in T0.12.
3. **Mail uses the file provider.** Verify and reset mails are written to `tmp/mail`, and the env schema blocks production boot with it. Open: a real provider, which needs an owner decision and an account.

## Not done, UNVERIFIED or deferred

- The pages still use mocks (`apps/web/mocks/auth.ts`); wiring forms to this API is the next T0.11 step.
- No Playwright end-to-end test yet.
- Session reading in the app layout is not built.
