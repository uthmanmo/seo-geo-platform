# ADR-011: encrypted backup staging

Code-only, not enabled. This path does not pick a storage service, upload a backup, schedule a job, rotate an object, accept a customer erasure request, or delete a row. The existing retention worker remains marker-only. Do not use a production connection to test this path.

## What the script does

`scripts/ops/backup-encrypted.sh` takes an existing, caller-owned staging directory with mode 0700 and the owner's verified, current RSA recipient certificate (PEM). Keep the private key off the backup host. Set `PGHOST`, `PGDATABASE` and `PGUSER` for the intended database; use libpq's restricted `PGPASSFILE` for credentials, and verify the host and transport settings independently. Use Linux with OpenSSL 3 and a PostgreSQL client at least as new as the server. File paths in the schedule must be under directories owned by the operator and unavailable to untrusted writers.

`pg_dump` makes a custom-format stream. The script encrypts the stream with OpenSSL CMS (AES-256-GCM) before writing to disk, and only names a successful archive `rasad-*.cms`. There are no plaintext dump files. Incomplete output retains its hidden staging name and must not be uploaded. Successful files also retain their staging hard link, so stage storage needs a lifecycle that the owner separately approves. The script does not overwrite or remove files. A recipient certificate encrypts data but does not prove who created an archive. The storage manifest and provenance checks still need to be designed.

## Before scheduling or using real data

- Verify storage provider, region, permissions, recipient certificate fingerprint, private-key custodian and off-host recovery access. Never supply a private key on the backup host.
- Set up daily scheduling, off-host upload, upload verification, 14-day lifecycle and failure alerts separately. Do not enable them from this repo change.
- Run a monthly restore against a new isolated database after real backups exist. Decrypt and verify to completion into a restricted scratch location before providing any plaintext to `pg_restore`. Do not feed unverified streaming decryption output directly to a restore. Check archive structure and compare schema, grant configuration and synthetic row counts before redirecting any traffic. No RPO/RTO is certified here.
- For old backups containing erased accounts, decide and test how the restore process prevents erased data from coming back into a live system. Retention, erasure and legal text stay separate release gates.

## Local test

`bash scripts/ops/backup-encrypted.test.sh` uses synthetic dump bytes and a throwaway key in `/tmp/rasad-scratch/`. It proves encrypt/decrypt round trip, final naming, no overwrites, private permissions, and refusal on missing certificate, wrong recipient, non-private directory, dump failure and damaged ciphertext. It does not contact a database or cloud provider. The CI restore drill also encrypts a genuine PostgreSQL custom-format dump of synthetic rows with a throwaway certificate. It authenticates and verifies the recovered bytes before restoring into a separate test database, then checks rows, grants and RLS. The drill keeps dump bytes in memory. A production backup, off-host recovery and use of the owner's key remain unverified.

## Offline retention review

The test-only inventory function takes an explicit elapsed duration (14 days in the ADR-011 test), injected UTC timestamps and one synthetic scope. It keeps the cutoff boundary out of the review list, excludes holds and unverified archives, and blocks incomplete, duplicate, mixed-scope, invalid or future-dated inventories. A candidate is only a synthetic version reference to review. This does not verify provider inventory completeness, trusted completion times, legal holds, available restore points, or permissions. No deletion command, account connection, storage list, or schedule is introduced.
