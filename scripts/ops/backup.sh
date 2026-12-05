#!/usr/bin/env bash
# Writes one custom-format pg_dump of the database to a NEW file. Never overwrites, never deletes.
#   BACKUP_DATABASE_URL  (or MIGRATE_DATABASE_URL, or DATABASE_URL_DIRECT)  owner-capable login URL
#   BACKUP_DIR           directory for the dump (default ./backups, created if missing)
# Prints the dump path on success. The URL is never printed (it is visible to other local users in the process list while pg_dump runs: run this on a trusted host).
# Retention (removing old dumps) is deliberately not done here: it deletes data and is a TO DECIDE item.
set -euo pipefail
url="${BACKUP_DATABASE_URL:-${MIGRATE_DATABASE_URL:-${DATABASE_URL_DIRECT:-}}}"
if [ -z "$url" ]; then
  echo "backup: set BACKUP_DATABASE_URL (or MIGRATE_DATABASE_URL / DATABASE_URL_DIRECT)" >&2
  exit 2
fi
dir="${BACKUP_DIR:-./backups}"
mkdir -p "$dir"
file="$dir/rasad-$(date -u +%Y%m%dT%H%M%SZ).dump"
if [ -e "$file" ]; then
  echo "backup: $file already exists, not overwriting" >&2
  exit 3
fi
umask 077
if ! pg_dump --dbname="$url" --format=custom --file="$file" 2>/tmp/backup-err.$$; then
  # pg_dump errors can name the host or user: show only that it failed
  rm -f "$file" /tmp/backup-err.$$
  echo "backup: pg_dump failed (no file written)" >&2
  exit 4
fi
rm -f /tmp/backup-err.$$
pg_restore --list "$file" >/dev/null
echo "$file"
