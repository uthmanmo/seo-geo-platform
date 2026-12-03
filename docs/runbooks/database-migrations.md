# Database migrations and restore

## Rules

- Forward-only. Never edit an applied migration file. The runner fails on a checksum mismatch.
- A mistake is fixed with a new migration (fix-forward).
- Run the migration on a fresh database in CI before it ships. The CI PostgreSQL 18.7 container is the authority.

## Fix-forward plan

1. Stop writes if data is at risk.
2. Write a new numbered migration that corrects the schema.
3. Test it on a copy restored from the latest backup.
4. Apply it.

## Restore plan

1. Create a new empty database on the same major version.
2. `pg_restore --exit-on-error -d <new db> <dump>` using a client of the same or newer version than the server.
3. Check row counts, `credit_balance` for a few workspaces, RLS flags, and that `app_user` has no access to auth tables.
4. Point the app at the new database.

The drill in `packages/db/src/restore-drill.ts` runs these checks in CI against a seeded database (`pnpm --filter @seo-geo/db db:restore-drill`). Backup schedule, retention and the hosting provider are TO VERIFY and not decided.

## Roles

`app_owner` runs migrations and owns the tables. `app_user` is the application role and is subject to RLS. Both are NOLOGIN in migrations. Production passwords are out of scope for T0.3.
