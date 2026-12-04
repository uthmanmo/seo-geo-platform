# Security review: T0.11 step 5a, real role on the workspace pages

Scope: `apps/web/lib/workspace-context.ts` and the five `/w/[ws]/*` pages (today, sites, credits, members, settings).

## Change

- Before: the pages took the role from a `?role=` query parameter or a hard-coded `"owner"` (mock behaviour). A viewer could add `?role=owner` and see owner controls. No write path sat behind those controls, but the UI was lying about permissions.
- Now: every page calls `getWorkspaceContext(ws)`, which reads the signed-in user's own membership (RLS-filtered `listWorkspaces`) and returns the real role. The `role` query parameter is no longer read. The page re-checks membership itself, so it does not depend on the layout having run.
- No session, a slug the user does not belong to, a missing slug and a database error all end in the same 404.
- The screen kit's "editor" is the tenancy package's "member" (`toScreenRole`).
- The hard-coded credits value `12` was removed from the credits page, so no made-up number is shown to users. The real balance comes with the ledger read (next PR).

## Negative tests (real)

- A viewer with `?role=owner` in the URL gets no write control.
- A member gets the control (shown as editor).
- The members page returns 404 for a workspace the user is not in.
- Layout tests from step 4 still cover the tenant gate.

## Known gaps

- Role display only. Real write actions must still call `withMember(..., minRole)` on the server; none exist behind these screens yet.
- The layout and each page query the workspace list separately (two reads per navigation).
- The `?scenario=` preview parameter is still read on these pages (display states only, no data effect). To be removed with the mocks.
