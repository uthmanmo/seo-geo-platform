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

## Scripts (T0.17 part 3)

- Backup: `BACKUP_DATABASE_URL=<owner login URL> BACKUP_DIR=<dir> bash scripts/ops/backup.sh`. Writes one `rasad-<UTC time>.dump` (custom format) to a new file, checks it with `pg_restore --list`, prints the path. Never overwrites and never deletes. Needs `pg_dump` of the same major version as the server or newer (18 for the pinned PostgreSQL 18.7). Run before every migration (deploy step 3).
- Restore: `RESTORE_DATABASE_URL=<empty target URL> RESTORE_CONFIRM=<target database name> bash scripts/ops/restore.sh <dump>`. Refuses unless the target answers, the typed name matches, and the target has no tables. Never drops or overwrites. Exit codes: 2 missing input, 4 cannot connect, 5 confirmation missing, 6 not empty, 7 pg_restore failed.
- The URL is never printed, but it is visible in the process list while the command runs. Use a trusted host.
- Retention (deleting old dumps), schedule, storage and encryption are not built: they are TO DECIDE below. Until then, copy the dump somewhere safe by hand.
- Verified: the guard paths (tests in `packages/db/src/ops-scripts.integration.test.ts`). UNVERIFIED: the dump and restore round trip itself, because the sandbox and the CI runner have no `pg_dump` 18. The test runs it automatically where the client is 18 or newer. The existing restore drill in CI covers the same commands through the pinned postgres:18.7 image.

## Not decided yet (TO DECIDE)

Backup schedule, retention, where dumps are stored, who can read them, whether they are encrypted, and the recovery time and data loss targets. Until they are decided there is no backup, and this runbook has never been run against a real production database.
