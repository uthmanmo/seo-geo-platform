#!/usr/bin/env bash
# ADR-011 local staging only. A host scheduler and off-host upload are separate, unconfigured steps.
# Uses libpq's PG* environment and a restricted PGPASSFILE, never a password or URL in argv.
set -euo pipefail
umask 077

if [[ $# -ne 2 || -z "${PGHOST:-}" || -z "${PGDATABASE:-}" || -z "${PGUSER:-}" ]]; then
  printf '%s\n' 'usage: set PGHOST, PGDATABASE and PGUSER, then pass an existing output directory and a public recipient certificate (PEM)' >&2
  exit 2
fi
out=$1
cert=$2
if [[ ! -d "$out" || ! -f "$cert" || ! -r "$cert" ]]; then
  printf '%s\n' 'backup: output directory or public certificate is not available' >&2
  exit 2
fi
# Require a private, owned leaf directory; the operator must also secure all parent directories.
if [[ ! -O "$out" || -L "$out" || "$(stat -c '%a' -- "$out")" != 700 ]]; then
  printf '%s\n' 'backup: output directory must be owned by the caller with mode 0700' >&2
  exit 2
fi
if ! openssl x509 -in "$cert" -noout -checkend 0 >/dev/null 2>&1; then
  printf '%s\n' 'backup: recipient must be a current X.509 certificate' >&2
  exit 2
fi

# Open a unique, private staging file. An error preserves the encrypted partial output for diagnosis;
# the final .cms name exists only after both pg_dump and encryption succeed. Nothing deletes a file.
staging=$(mktemp -- "$out/.rasad-encrypted-XXXXXXXXXX")
name="$out/rasad-$(date -u +%Y%m%dT%H%M%SZ)-${staging##*-}.cms"
if ! { pg_dump --format=custom 2>/dev/null | openssl cms -encrypt -binary -stream -outform DER -aes-256-gcm -recip "$cert" >"$staging" 2>/dev/null; }; then
  printf '%s\n' 'backup: dump or encryption failed; no archive was published' >&2
  exit 3
fi
if ! ln -T -- "$staging" "$name"; then
  printf '%s\n' 'backup: could not publish archive without overwrite' >&2
  exit 4
fi
printf '%s\n' "$name"
