# Security review: members page (step 5c-3)

Scope: `WorkspaceService.listMembersNamed`, `apps/web/.../members/{page,actions}.tsx`, `lib/members-data.ts`. Reviewer: the author, not independent. Role rules themselves were reviewed with the tenancy package; this step adds a read and a UI over them.

## What it adds

- `listMembersNamed(userId, workspaceId)`: inside `withMember(..., "viewer")`, joins `memberships` with `workspace_member_names()` (migration 0007). Returns user id, display name, role, joined date. No email.
- Members page: list for every member; role selector and remove button only for admins and owners, never on yourself, never on an owner unless the actor is an owner.
- Server actions `changeRoleAction`, `removeMemberAction`. Actor id and workspace id come from the session and the URL slug (through `getWorkspaceContext`), never from the form. The form carries only the target user id and, for roles, the new role.

## Where the real decision is made

The buttons are a convenience. `changeRole` and `removeMember` use `withMember(..., "admin")` and the database policies and last-owner constraint (tested in `tenancy.integration.test.ts`: admin cannot touch an owner, last owner cannot leave, parallel demotions). Every refusal becomes `forbidden`, so the answer does not reveal which workspaces or users exist. The error code in the URL is read through an allow-list of three values.

## Negative tests

- Service (real PostgreSQL, app_user): a non-member, a missing workspace id and a non-UUID all get `forbidden`; the result has no email; the database function refuses a caller who is not a member or has no user (42501).
- Page: another tenant is a 404; a failed read shows an error and no list; viewer and member get no controls; an admin gets no control for the owner or for themselves; unknown error values in the URL show nothing.
- Actions: actor and workspace ignore form fields that name another actor or workspace; the other tenant's slug is a 404 and never reaches the service; refusal, last-owner and unexpected errors map to codes.

## Known gaps

- No invite list or invite form yet (invite accept and resend are still mocks).
- Removing a member uses a two-step details control with no JavaScript; no name in the confirm text (catalog placeholders are not wired).
- No rate limit on these actions (T0.12). Audit rows for role change and remove already exist in the service.
- Display names are user-chosen text; rendered as text only.
- Arabic copy needs native review.
