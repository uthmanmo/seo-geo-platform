# P1-W1: wire dispatch and reaper in the worker

Author: the build agent, self-review (not an independent audit). Status: UNVERIFIED by a human reviewer.

## Change

- `apps/worker/src/jobs-config.ts`: reads six variables (`AUDIT_DISPATCH_CRON`, `_MIN_AGE_SECONDS`, `_LIMIT`, `AUDIT_REAPER_CRON`, `_MARGIN_SECONDS`, `_LIMIT`). No value is in code. `startWorker` passes the result to `registerWorkers`, which already schedules a job only when it receives its config.
- DB calls go through the runtime role with no workspace and no user, to the job-only definer functions from 0022 (list queued) and 0023 (reap stale). No new migration, no new dependency.

## What stays safe

- Nothing set: neither job is scheduled (test with a real queue schema).
- Partial set, wrong shape, negative or fractional number, zero limit: the worker refuses to start before it touches the database. The message names variables, never values (test).
- The crawl flag is untouched (`AUDIT_CRAWL_ENABLED=false`). With crawling off no worker is subscribed to the audit queue, so dispatch only puts jobs on the queue and they wait. The reaper only closes runs that are already running.
- The reaper age is the job expiry plus the margin; a margin below 0 is refused (existing check).

## Not done / TO VERIFY

- Real values for cron, min age, margin and limit are not recorded anywhere I could find; the owner or Main must supply them for deployment. I did not invent any.
- Retention is not wired (waiting for age and cron).
- Cron validity is checked by shape (5 fields); pg-boss validates the expression when scheduling. Behavior of a bad 5-field expression at start: TO VERIFY.
- Not run on a production host. Job logging and alerts for a failed pass: not built.
