# Background job settings (dispatch, reaper, retention)

Set these in the worker's environment at deploy time. They are not defaults in code. With none of a job's three variables set, that job is not scheduled. With some but not all, or an invalid value, the worker refuses to start (the error names variables, never values).

Owner-approved values (the owner's "موافق", 2026-12-07 06:20, relayed by Main):

| Job       | Variable                         | Value                                                                 |
| --------- | -------------------------------- | --------------------------------------------------------------------- |
| Dispatch  | `AUDIT_DISPATCH_CRON`            | `* * * * *` (every minute)                                            |
| Dispatch  | `AUDIT_DISPATCH_MIN_AGE_SECONDS` | `30`                                                                  |
| Dispatch  | `AUDIT_DISPATCH_LIMIT`           | `20`                                                                  |
| Reaper    | `AUDIT_REAPER_CRON`              | `*/5 * * * *` (every 5 minutes)                                       |
| Reaper    | `AUDIT_REAPER_MARGIN_SECONDS`    | `1200` (20 minutes, added to the audit job expiry)                    |
| Reaper    | `AUDIT_REAPER_LIMIT`             | `50`                                                                  |
| Retention | `AUDIT_RETENTION_CRON`           | `0 3 * * *` (daily at 03:00 UTC)                                      |
| Retention | `AUDIT_RETENTION_AGE_DAYS`       | `90`                                                                  |
| Retention | `AUDIT_RETENTION_LIMIT`          | NOT DECIDED (owner value needed; retention stays off until it is set) |

Notes

- Retention is archive/mark only (migration 0025). It deletes nothing. Real removal is not built.
- The cron time zone is the pg-boss default, which is UTC. TO VERIFY on the first deployed run.
- Dispatch only puts queued runs on the queue. With `AUDIT_CRAWL_ENABLED` false (the shipped state) no worker takes audit jobs, so they wait.
- Source: `apps/worker/src/jobs-config.ts`; review: `docs/security-reviews/p1-w1-workers.md`.
