# Security review: sv_sites and sv_site_verifications (Z0.1)

Scope: migration `0011_sv_sites.sql`. Reviewer: the author, not independent.

## What it adds

- `sv_sites` (a tracked domain) and `sv_site_verifications` (ownership challenges). Both carry `workspace_id`, with RLS enabled and forced. Policies use the same `app.workspace_id` setting as the P0 tables.
- Read: any member of the active workspace. Insert and update: owner or admin when a user is set, or a background job with a workspace and no user.
- Grants: select, insert, and update on named columns only. No DELETE, no TRUNCATE. Domain, workspace_id and created_by cannot be updated. Challenge token, site and method cannot be updated.
- A composite foreign key (site_id, workspace_id) stops a challenge from pointing at another workspace's site.
- A trigger makes `archived` final and sets `updated_at`.
- A partial unique index allows one verified row per domain across all workspaces, so two tenants cannot both claim the same domain.

## Negative tests (real PostgreSQL, app_user)

Member and viewer insert and update refused. Cross-workspace read returns zero rows, cross-workspace insert refused, no context returns zero rows. Delete, truncate and column tampering refused. Bad domains (scheme, port, path, no dot, empty, leading dash, double dot, space) refused. Archived cannot be restored. Verified without verified_at refused. Duplicate verified domain refused. Mismatched site and workspace refused. Short token and unknown method refused. File: `packages/db/src/sv-sites.integration.test.ts`.

## Known gaps

- No code performs the DNS, file or meta check yet, and nothing expires a verified site.
- A job context (no user) is trusted to be set only by server code, as with other P0 job paths.
- Domain regex is ASCII only: internationalised names must be stored in punycode.
