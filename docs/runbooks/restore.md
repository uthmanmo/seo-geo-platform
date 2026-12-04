# Runbook: restore

The migration side is in `database-migrations.md`. This page is the procedure and the practice run.

## Practice run (the restore drill)

`pnpm --filter @seo-geo/db db:restore-drill` builds a database, migrates it, seeds data, dumps it with `pg_dump`, restores it into a new database with `pg_restore --exit-on-error`, and checks schema, data, RLS flags, grants, functions and triggers. The number of RLS tables is computed from the migrations. CI runs it on every pull request against `postgres:18.7` using that image's own `pg_dump` and `pg_restore` (a client older than the server refuses to dump). Locally it needs `RESTORE_DRILL_ADMIN_URL`, `RESTORE_DRILL_DUMP_CMD` and `RESTORE_DRILL_RESTORE_CMD`.

## Real restore

1. Stop writes (take the app out of traffic or scale it to zero).
2. Create a new empty database on the same PostgreSQL major version.
3. `pg_restore --exit-on-error -d <new database> <dump file>`, using a client of the same or newer version than the server.
4. Check row counts, `credit_balance` for a few workspaces, that RLS is enabled and forced on the 10 tables that have it, and that `app_user` cannot select from `users` or `sessions`. The drill's checks are the list.
5. Repoint `DATABASE_URL` (and `DATABASE_URL_DIRECT`), start the app, wait for `/api/readyz` to return 200.

## Not decided yet (TO DECIDE)

Backup schedule, retention, where dumps are stored, who can read them, whether they are encrypted, and the recovery time and data loss targets. Until they are decided there is no backup, and this runbook has never been run against a real production database.
