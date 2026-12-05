# Security review: provenance labels and source licenses (Z0.4)

Scope: migration `0013_sv_provenance_licenses.sql`. Reviewer: the author, not independent.

## What it adds

- `sv_source_licenses`: global register, `app_user` has SELECT only, nothing seeded. Risk defaults to R3 and commercial use to unknown, so an unreviewed source looks risky. A source cannot be marked allowed or R0 without a reviewer and a verification date. Terms URL must be https.
- `sv_data_provenance`: one label per stored third-party measurement. Workspace tenancy, RLS enabled and forced, SELECT and INSERT only (append-only). Insert needs owner or admin, or a job with no user. Precision, method and tier come from fixed lists. The site, if set, must belong to the same workspace.
- `retention_until` is a column only. No job deletes by it (ADR-009 decision 2).

## Negative tests (real PostgreSQL, app_user)

License register: insert, update, delete refused; defaults are R3 and unknown; allowed or R0 without reviewer refused; bad risk and http URL refused. Provenance: member refused; update, delete, truncate refused; bad precision, null precision, bad method and tier refused; unknown provider or license refused; bad subject table name and more than 10 notes refused; another workspace and another workspace's site refused; no-context and other-tenant reads return nothing. File: `packages/db/src/sv-provenance.integration.test.ts`.

## Known gaps

- `subject_table` and `subject_id` have no foreign key (the target table varies), so a label can point at a row that does not exist. Application code must write them together with the measurement.
- Notes are free text (up to 10 entries). They must never hold secrets or client data. Nothing enforces that in the database.
- The register has no staff write path yet.
