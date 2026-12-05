#!/usr/bin/env bash
# Restores a dump from scripts/ops/backup.sh into an EMPTY database. It never drops or overwrites anything.
#   RESTORE_DATABASE_URL  URL of the empty target database (must already exist, same major version or newer client)
#   RESTORE_CONFIRM       must equal the target database name, typed by a person
#   $1                    path to the dump file
# Refuses a target that already has any user table. Uses pg_restore --exit-on-error.
set -euo pipefail
file="${1:-}"
url="${RESTORE_DATABASE_URL:-}"
if [ -z "$file" ] || [ ! -f "$file" ]; then echo "restore: pass the dump file path" >&2; exit 2; fi
if [ -z "$url" ]; then echo "restore: set RESTORE_DATABASE_URL to the empty target database" >&2; exit 2; fi
name="$(psql -XAtq "$url" -c 'select current_database()' 2>/dev/null || true)"
if [ -z "$name" ]; then echo "restore: cannot connect to the target database" >&2; exit 4; fi
if [ "${RESTORE_CONFIRM:-}" != "$name" ]; then
  echo "restore: set RESTORE_CONFIRM to the target database name to proceed" >&2
  exit 5
fi
count="$(psql -XAtq "$url" -c "select count(*) from pg_tables where schemaname not in ('pg_catalog','information_schema')" 2>/dev/null)"
if [ "$count" != "0" ]; then
  echo "restore: target database is not empty ($count tables), refusing" >&2
  exit 6
fi
pg_restore --exit-on-error --dbname="$url" "$file" >/dev/null 2>&1 \
  || { echo "restore: pg_restore failed" >&2; exit 7; }
echo "restore: done"
