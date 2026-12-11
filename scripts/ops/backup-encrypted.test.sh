#!/usr/bin/env bash
# Offline: synthetic bytes instead of pg_dump, locally generated recipient keys, no real database.
set -euo pipefail
umask 077
scratch=/tmp/rasad-scratch
mkdir -p "$scratch"
run=$(mktemp -d -- "$scratch/backup-encrypted-test-XXXXXXXXXX")
ops=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
mkdir "$run/bin" "$run/ok" "$run/failure"
export TMPDIR="$run"

cat > "$run/bin/pg_dump" <<'STUB'
#!/bin/bash
if [[ "$*" != "--format=custom" ]]; then exit 90; fi
printf 'synthetic pg_dump fixture\n'
if [[ "${FAKE_DUMP_FAIL:-0}" == 1 ]]; then
  printf 'sensitive fixture database diagnostic\n' >&2
  exit 88
fi
STUB
chmod 700 "$run/bin/pg_dump"
PATH="$run/bin:$PATH"; export PATH
export PGHOST=127.0.0.1 PGDATABASE=synthetic PGUSER=synthetic
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=RasadSyntheticTest \
  -keyout "$run/key.pem" -out "$run/cert.pem" >"$run/cert-output.log" 2>&1

if bash "$ops/backup-encrypted.sh" "$run/ok" "$run/missing-cert.pem"; then
  printf '%s\n' 'failed: accepted a missing recipient certificate' >&2; exit 1
fi
mkdir -m 755 "$run/not-private"
if bash "$ops/backup-encrypted.sh" "$run/not-private" "$run/cert.pem"; then
  printf '%s\n' 'failed: accepted a non-private directory' >&2; exit 1
fi
archive=$(bash "$ops/backup-encrypted.sh" "$run/ok" "$run/cert.pem")
[[ -f "$archive" && "$archive" == "$run/ok/rasad-"*.cms ]]
[[ "$(stat -c '%a' -- "$archive")" == 600 ]]
if grep -aFq 'synthetic pg_dump fixture' "$archive"; then
  printf '%s\n' 'failed: plaintext found on disk' >&2; exit 1
fi
restored=$(openssl cms -decrypt -binary -inform DER -in "$archive" -recip "$run/cert.pem" -inkey "$run/key.pem")
[[ "$restored" == 'synthetic pg_dump fixture' ]]
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=RasadOtherSyntheticRecipient \
  -keyout "$run/other-key.pem" -out "$run/other-cert.pem" >"$run/other-cert-output.log" 2>&1
if openssl cms -decrypt -binary -inform DER -in "$archive" -recip "$run/other-cert.pem" \
  -inkey "$run/other-key.pem" >"$run/wrong-recipient-output.log" 2>&1; then
  printf '%s\n' 'failed: wrong recipient successfully decrypted the archive' >&2; exit 1
fi
if grep -aFq 'synthetic pg_dump fixture' "$run/wrong-recipient-output.log"; then
  printf '%s\n' 'failed: wrong recipient received fixture plaintext' >&2; exit 1
fi
archive2=$(bash "$ops/backup-encrypted.sh" "$run/ok" "$run/cert.pem")
[[ "$archive" != "$archive2" && -f "$archive" && -f "$archive2" ]]
if FAKE_DUMP_FAIL=1 bash "$ops/backup-encrypted.sh" "$run/failure" "$run/cert.pem" >"$run/failure.log" 2>&1; then
  printf '%s\n' 'failed: pg_dump failure reported success' >&2; exit 1
fi
if compgen -G "$run/failure/*.cms" >/dev/null || grep -Fq 'sensitive fixture' "$run/failure.log"; then
  printf '%s\n' 'failed: errored archive was published or DB diagnostic leaked' >&2; exit 1
fi
cp -- "$archive" "$run/truncated.cms"
truncate -s -1 "$run/truncated.cms"
if openssl cms -decrypt -binary -inform DER -in "$run/truncated.cms" -recip "$run/cert.pem" \
  -inkey "$run/key.pem" >"$run/truncated-output.log" 2>&1; then
  printf '%s\n' 'failed: truncated archive reported successful decryption' >&2; exit 1
fi
# Keep the CMS structure intact and flip a byte inside the 16-byte GCM tag.
python3 - "$archive" "$run/corrupt.cms" <<'PYTEST'
from pathlib import Path
import sys
p = bytearray(Path(sys.argv[1]).read_bytes())
# OpenSSL's streamed CMS encoding ends with the GCM tag and three end-of-content pairs.
assert p[-24:-22] == bytes((4, 16)) and p[-6:] == bytes(6)
p[-7] ^= 1
Path(sys.argv[2]).write_bytes(p)
PYTEST
if openssl cms -decrypt -binary -inform DER -in "$run/corrupt.cms" -recip "$run/cert.pem" \
  -inkey "$run/key.pem" >"$run/corrupt-output.log" 2>&1; then
  printf '%s\n' 'failed: archive with a changed authentication tag decrypted successfully' >&2; exit 1
fi
printf '%s\n' 'encrypted backup: round trip, no overwrite, permissions and refusals passed'
