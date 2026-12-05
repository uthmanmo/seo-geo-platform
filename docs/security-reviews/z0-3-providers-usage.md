# Security review: provider catalog, limits, bindings, usage (Z0.3)

Scope: migration `0012_sv_providers_usage_limits.sql`. Reviewer: the author, not independent.

## What it adds

- Global tables `sv_data_providers` and `sv_plan_limits`: no workspace_id, no RLS, `app_user` gets SELECT only. Nothing is seeded. A provider row starts disabled, and a row with a legal flag cannot be enabled (check constraint).
- Tenant tables `sv_provider_bindings` and `sv_provider_usage`: workspace_id, RLS enabled and forced, policies on the `app.workspace_id` setting.
- Spend rules enforced in the database: a free binding must have zero caps. A user request needs owner or admin for a free binding and the owner for paid or hybrid. A job (no user) can write only a free binding. This stops a job or an admin from switching a workspace to paid on their own.
- Usage is append-only: SELECT and INSERT only. A site on a usage row must belong to the same workspace (composite foreign key).
- Update on bindings is limited to mode, chain and the two caps. Category and workspace cannot change.

## Negative tests (real PostgreSQL, app_user)

Catalog and limits: insert, update, delete refused. Legal-flagged enabled row, bad id and negative limit refused. Bindings: member refused, admin and job refused for paid, free binding with a cap refused, negative cap refused, switching to paid by a job or admin refused and the row unchanged, duplicate category refused, delete and column tampering refused, chain not an array or too long refused, other workspace sees and changes nothing. Usage: member refused, update, delete and truncate refused, negative units or cost refused, unknown provider refused, other workspace and another workspace's site refused, no-context read returns nothing. File: `packages/db/src/sv-providers.integration.test.ts`.

## Known gaps

- Enforcement of a monthly cap happens in application code that does not exist yet. The database only stores the cap and limits who can set it.
- The catalog is writable only by the owner role. Who may do that, and how, is a later decision.
- `chain` is free-form JSON checked only for array shape and length. The shape is checked by the zod config in code.
- A job with a workspace context is trusted to be server code.
