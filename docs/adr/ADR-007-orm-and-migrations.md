# ADR-007: ORM and migrations

Status: ACCEPTED (2026-12-05). Written for T0.3. Reason for the change: the owner answered "اقبل" (accept) to the ADR-007 summary on WhatsApp on Dec 5 2026 at 08:06 (wamid.HBgMOTY2NTY3NzY0Njk0FQIAEhgUM0IzMzRENkY1OUY4RENFNjg1N0YA). The decision has been in use since T0.3 (PR #35): drizzle-orm queries, hand-written forward-only SQL migrations, the checksum-checked runner, and the production runner `db:migrate` (PR #61). The restore path is tested in CI by the restore drill. The known risk (dev-only esbuild advisory via drizzle-kit) is unchanged and stays listed below.

## Context

T0.3 needs a database package. The spec section 5 tables, row-level security, roles, triggers and SECURITY DEFINER auth functions (ADR-004) and the credit ledger (ADR-005) must be exact. ADR-002 says the CI PostgreSQL 18.7 container is the authority for database behavior.

## Decision

- `drizzle-orm` 0.45.4 and `drizzle-kit` 0.31.11, exact pins.
- Migrations are hand-written SQL files in `packages/db/migrations`, applied in file order by `packages/db/src/migrate.ts`. Drizzle Kit is not used to generate or apply them. `packages/db/src/schema.ts` is a typed mirror for queries, and a test checks it against the migrated database for drift.
- RLS, roles, triggers and functions are SQL only, because Drizzle cannot express them fully.
- Migrations are forward-only. The runner takes an advisory lock, records a checksum per file in `migrations_meta.schema_migrations`, and refuses to run if an applied file was edited.
- Rollback is a fix-forward migration plus restore from a backup. The restore path is tested in CI by `pnpm --filter @seo-geo/db db:restore-drill`. See `docs/runbooks/database-migrations.md`.
- Role passwords exist only as test passwords in `packages/db/src/test-roles.ts`. Migrations create `app_owner` and `app_user` as NOLOGIN. Real passwords are out of scope (hosting provider is TO VERIFY).

## Known risk (option A, approved)

`drizzle-kit` 0.31.11 depends on the deprecated `@esbuild-kit/esm-loader` and `@esbuild-kit/core-utils` chain, which pulls `esbuild` about 0.18.20. pnpm prints a deprecation warning. It is a dev-only dependency, used only for `drizzle.config.ts` introspection, and is never part of the runtime or build. Revisit when a later drizzle-kit release drops the chain.

## Consequences

- The SQL is the source of truth. Changing a table means a new migration and a mirror update in `schema.ts`.
- No automatic down migrations.
- Differences from the proposed ADR-004 and ADR-005 text, for the separate status PR: the ADR-005 table lists adjust as `<> 0`, while the approved rule is no negative adjustments, so the migration enforces `amount > 0` for adjust. ADR-004 section 5 mentions own-row access for `app_user`, while the approved strict rule gives `app_user` no direct access to users, sessions, oauth_accounts or email_tokens, and eight auth functions (find user by email, create user, find, create and revoke session, revoke all sessions, create and consume email token) instead of about five. OAuth functions wait for T0.5.

## Alternatives

- Generated Drizzle migrations: rejected, they cannot express RLS, roles or triggers.
- Prisma or Kysely: not evaluated here. TO VERIFY if the choice is reopened.
