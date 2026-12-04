# ADR-003: Job queue on PostgreSQL with pg-boss

Status: ACCEPTED by the owner on Dec 4, 2026. Source: Othman's WhatsApp message of Dec 4 20:59, message ID `wamid.HBgMOTY2NTY3NzY0Njk0FQIAEhgUM0IxNjQxMDQ1ODhFN0U3RDdDNUQA` ("تمام نفذ", "OK, do it"), a reply to the four-point recommendation that included accepting this ADR. Reason for accepting: pg-boss is already running in `packages/jobs` with passing retry, dead-letter and role-separation tests, it needs no new service, and the choice is cheap to reverse because only `packages/jobs` depends on it. The open items below stay open.

## Context

P0 needs background work with retries, backoff, dead-letter handling and scheduling (the first real job releases overdue credit reservations every 5 minutes, ADR-005). The budget is near zero and fewer services is better (`docs/architecture/tech-stack-decision.md`, ADR-D04 left it as "pg-boss or Graphile Worker, TO DECIDE"). The database rules of ADR-004 still apply: the running app is `app_user`, which cannot create or alter schema.

## Decision

- Use `pg-boss` 12.38.2 (exact pin) on the same PostgreSQL, in its own schema `pgboss` owned by `app_owner` (migration 0006 creates the schema).
- Installation is separate from running. `installQueues` (owner login only, run by the migration job) lets pg-boss create its tables and queues and then grants the runtime role exactly: usage on the schema, DML on its tables, usage on sequences, execute on functions. The runtime instance (`createBoss`) never migrates or creates a schema.
- Every queue has a dead-letter queue (`<name>.dead`), 3 retries with exponential backoff (5 s start, 300 s cap) and a 300 s expiry. These numbers are config defaults and TO VERIFY with the owner.
- Handlers keep no state and log nothing; the only job today is the credit-reservation expiry, plus a test job that proves retry and dead-letter.

## Evidence

Integration tests in `packages/jobs/src/jobs.integration.test.ts` against real PostgreSQL: a failing job retries and lands in the dead-letter queue while a good job completes; a worker killed mid-job has the job retried by another worker; the runtime role cannot create or alter anything in the queue schema.

## Alternatives

- Graphile Worker: also Postgres-backed and good. Not chosen because pg-boss gave the owner-installs, runtime-only-uses split we needed, and the first choice is cheap to reverse.
- A hand-written queue table: rejected, it would mean writing retry, backoff, locking and dead-letter ourselves.
- Redis with BullMQ: rejected for P0, one more service to run and secure. Revisit if measured throughput goes beyond what Postgres handles comfortably.

## Consequences

- Queue state lives in the same database, so a restore (see `docs/runbooks/restore.md`) also restores queued jobs, and a long job holds a pooled connection.
- pg-boss tables are not under RLS and are not tenant data. A job that works on tenant data must set the tenant context itself (`app.workspace_id`) inside its own transaction. No such job exists yet, so that rule has no test yet.
- A pg-boss upgrade can change its schema; `installQueues` upgrades it with the owner login, so upgrades go through the migration job, never the running app.

## Open items

- TO VERIFY: pg-boss 12.38.2 licence, install scripts and release age (14-day rule). The pin is recorded in `docs/STATE.md` (T0.8) and `docs/security-reviews/t0-8.md`; not re-checked here.
- The worker process (`apps/worker`) has no deployment story yet (see `docs/runbooks/deploy.md`).
- Nothing calls `installQueues` in a deploy: `db:migrate` creates only the `pgboss` schema (migration 0006), so a fresh environment has no queues and the worker refuses to start. A deploy step is needed.
- pg-boss error events are still swallowed (`boss.on("error", ...)`). The redacting logger from T0.13 now exists and should receive them.
- The admin job list page still uses a staff fixture and shows nothing live in production.
