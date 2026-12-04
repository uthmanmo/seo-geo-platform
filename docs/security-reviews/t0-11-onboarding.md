# Security review: T0.11 step 4, onboarding and the /w/[ws] tenant gate

Scope: `apps/web/app/[locale]/(app)/onboarding/*`, `apps/web/app/[locale]/(app)/w/[ws]/layout.tsx`, `apps/web/lib/{tenancy-service,workspace-access,onboarding}.ts`. The database side (RLS, `withMember`, `createWorkspace`) was reviewed in `t0-6.md` and is unchanged.

## Behaviour

- Create workspace is a server action. The user id comes from the server-side session, never from the form. The form carries only name and slug; the service validates both again (length, slug pattern, reserved words) and requires a verified email.
- Failures show four fixed messages (invalid, taken, unverified, generic). A database error or a `forbidden` from the service is shown as the generic message, so nothing about the database or other tenants leaks.
- `/w/<slug>/...`: the layout looks the slug up in the signed-in user's own workspace list (RLS-filtered by `withUser`). A slug the user is not a member of and a slug that does not exist both end in the same 404. A database error also ends in 404, not in a page.
- Server actions use Next.js's built-in origin check against the host header. No extra token is added.
- Onboarding redirects a user who already has a workspace to it, so the page cannot be used to probe.

## Negative tests (real)

- Another tenant's slug and a missing slug both throw the 404, and the tenant content is not rendered.
- No session: 404, and the workspace list is not queried.
- The list is requested only for the signed-in user id.
- A database failure counts as no membership.
- Onboarding passes the session user id to the service, and maps `forbidden`, a raw connection error and unknown codes to the generic message.
- Database-level cross-tenant tests live in `packages/tenancy/src/tenancy.integration.test.ts` (member, non-member, role too low, RLS).

## Known gaps (also in STATE.md)

- The role from the membership is not yet passed to the screens: the display-only workspace screens still pass `role="owner"` from the mocks. They must read the real role before any write action is added. This is the next change; until then no write path exists behind those screens.
- The layout loads the workspace list once per navigation; no caching.
- No rate limit on workspace creation per user (T0.12).
- Settings (profile, sessions, members) and the credits balance read are not built.
- Arabic strings for the new onboarding copy need native review.
- jsdom only; no browser end-to-end test (T0.15).
