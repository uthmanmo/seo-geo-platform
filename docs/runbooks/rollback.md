# Runbook: rollback

Migrations are forward-only, so rollback has two parts that behave differently.

## Application code

The previous build can be started again as long as it works with the current schema. Every migration so far only adds tables, columns, policies or functions, or replaces a function with the same signature, so the previous build keeps working. Check this for the specific migration before relying on it: a migration that drops or renames something breaks the old build and needs the database path below.

1. Start the previous build (same environment).
2. Wait for `/api/readyz` to return 200, then switch traffic.
3. Keep the failed build's logs. Logs are redacted, but do not paste them into public places.

## Database

There is no down migration. Choose one:

- **Fix forward** (default): write a new numbered migration that corrects the problem, test it on a copy restored from the latest backup (`restore.md`), apply it.
- **Restore**: only when data is damaged. Restoring loses everything written after the backup. Stop writes first, restore into a new database, check it, then repoint `DATABASE_URL`. The credit ledger is append-only, so a restore to an older point also drops ledger rows written since; decide with the product owner before doing it once real credits exist.

A migration that contains a destructive statement must carry `-- allow-destructive: <reason>` (migration lint) and its PR must say how it is undone, so the reason is also the rollback note.

## After any rollback

Add the incident and the fix to `docs/STATE.md` open items.
