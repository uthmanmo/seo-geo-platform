# ADR-010: Database and deploy architecture (portable, free now)

Status: ACCEPTED (2026-12-05). Basis: the owner's WhatsApp message of Dec 5 2026 at 10:38 (wamid.HBgMOTY2NTY3NzY0Njk0FQIAEhgUM0I0MDAwQjVGMzA1QjY0QTAyRUUA): he delegated the decision, asking for the correct choice that becomes no future obstacle, professional quality, free for now. The choices below were made by the assistant under that instruction. The owner can change any of them by a written message, and a change gets its own ADR. Nothing here creates an account, spends money or deletes data.

## Context

Today no real database exists. Tests use an embedded PostgreSQL 18.6 (dev speed only) and a `postgres:18.7` container in CI (the authority). The app needs PostgreSQL 18, the `citext`, `pg_trgm`, `pgcrypto` and `uuid-ossp` extensions, ICU locales for Arabic, two NOLOGIN roles (`app_owner`, `app_user`), row level security with `set_config(..., true)` per transaction, advisory locks, and a queue (pg-boss) in the same database (ADR-003, ADR-004, ADR-007).

## Decision

1. **PostgreSQL 18 with plain SQL only.** No vendor-specific feature, no vendor SDK for data access, no extension outside the four above plus what ships in PostgreSQL contrib. Any managed Postgres 18 that offers those four is acceptable. This keeps every host swappable.
2. **One host-agnostic image, three commands** (`web`, `worker`, `release`). Already built that way. CI now builds and starts it (PR Z0.8) so a broken image is caught before any host exists.
3. **The portable default is self-hosted PostgreSQL 18 in a container** next to the app, with backup and restore scripts (`scripts/ops`) and the CI restore drill as proof. It runs on any VPS or on a laptop, costs only the server, and removes the extension, role and version risk because we control all three.
4. **A managed database is a later swap, not a redesign.** The switch is two environment variables (`DATABASE_URL`, `MIGRATE_DATABASE_URL`) plus a dump and restore with `pg_dump` 18 and `pg_restore`. No code change is allowed to make that untrue.
5. **Free now means CI, local and the test containers.** Production is not started. The owner picks a host when he is ready (see "Owner decisions").
6. **Connection pooling is supported in transaction mode.** Tenant context uses transaction-local `set_config`, no session state, no session-level advisory locks outside the migration runner and the queue install (which use the direct URL). A pooler is therefore optional. A CI test against a real pooler is a planned item, not done (see Obstacles).
7. **Capabilities are checked, not assumed.** `checkCapabilities` already probes version, extensions, ICU and Arabic ordering on the CI container. Before any first deploy the same probe is run on the real database (checklist step), and a failing probe stops the deploy.

## Options read today (vendor pages, UNVERIFIED where noted)

| Option                                          | Free now                                                                                                                                                                                                        | Postgres 18 and extensions                                                                                                                                                          | Lock-in risk                                                                                                                                       |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Self-hosted container on a VPS or local machine | Free locally; a VPS costs money (not chosen)                                                                                                                                                                    | Yes: same `postgres:18.7` image CI uses.                                                                                                                                            | None.                                                                                                                                              |
| Neon                                            | A Free plan exists ($0/month). Limits UNVERIFIED (not read in detail). Source: https://neon.com/docs/introduction/plans                                                                                         | Its compatibility page (updated 2026-11-18) says Postgres 14 to 19 are supported, 18 is the default. The four extensions: UNVERIFIED. https://neon.com/docs/reference/compatibility | Low if we stay on plain SQL. Roles it creates are non-superuser: whether `app_owner` and `app_user` can be created as ADR-004 needs is UNVERIFIED. |
| Supabase                                        | Free plan: 500 MB database, 2 active projects, pauses after a week of low activity. https://supabase.com/kb/faqs/platform/database-only-cost and https://supabase.com/docs/guides/platform/free-project-pausing | Postgres 18 and the four extensions: UNVERIFIED.                                                                                                                                    | Low on data, but its extra platform roles may conflict with ADR-004: UNVERIFIED. A pausing free project is unsuitable for production.              |
| PostgreSQL itself                               | Source of the extension list: `pg_trgm`, `pgcrypto` and `uuid-ossp` are contrib modules shipped with PostgreSQL. https://www.postgresql.org/docs/current/contrib.html                                           | n/a                                                                                                                                                                                 | n/a                                                                                                                                                |

No price or limit above is a promise. Each must be re-read on the day the owner chooses.

## Future obstacles and how each is neutralized

| Obstacle                                                                                    | Neutralized by                                                                                                                 | Status                                          |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| Host lacks PostgreSQL 18                                                                    | Self-hosted container is the default; capability probe stops a deploy on a wrong version.                                      | Probe exists, runs in CI. Real host UNVERIFIED. |
| Host lacks an extension                                                                     | Only four named extensions; probe lists them; fall back to self-hosted.                                                        | Probe exists.                                   |
| Host will not let us create `app_owner` or `app_user`, or forces a superuser-like app login | `/api/readyz` returns 503 if `app_user` is superuser, BYPASSRLS or an owner member; deploy stops. Self-hosted is the fallback. | Check exists. Real host UNVERIFIED.             |
| Backup tool version older than server                                                       | Backups use `pg_dump` from the pinned 18.7 image, as CI does.                                                                  | Verified in CI.                                 |
| Migrations at deploy time                                                                   | Forward-only runner, checksum check, safe to repeat, `release` command run once per deploy, backup first.                      | Image run in CI (Z0.8).                         |
| Pooler breaks tenant context                                                                | Transaction-local `set_config`; no session state.                                                                              | Design only. Real pooler test planned.          |
| Broken image found on first deploy                                                          | CI builds and starts it.                                                                                                       | Done in Z0.8, pending CI.                       |
| SMTP TLS or AUTH differs on a real provider                                                 | In-process STARTTLS and implicit TLS test with a bad-cert case (planned PR).                                                   | Planned.                                        |
| Data from free providers cannot be shown with its source or licence                         | Z0 provenance and licence tables.                                                                                              | Merged.                                         |
| Cost surprise                                                                               | Free mode has zero caps in the database; only the owner can make a paid binding; triggers only notify.                         | Merged.                                         |
| Lock-in to a vendor                                                                         | Plain SQL, standard image, dump and restore path, no vendor SDK.                                                               | Policy.                                         |

## Owner decisions that remain (not acted on)

1. Hosting choice and account (self-hosted VPS, or a managed database). Needs his account and payment.
2. Email account and sender domain (SPF, DKIM, DMARC).
3. Retention period for third-party data, before it is first stored.
4. Real backup schedule, storage place and encryption.
5. Domain name and TLS certificate.
6. Native Arabic copy review and legal review.

## Consequences

- The app stays portable; the cost of changing host is a dump, a restore and two variables.
- Self-hosting means we own updates, backups and security until a managed service is chosen.
- This ADR does not state a price, a limit or a version support claim that was not read from the source listed next to it.
