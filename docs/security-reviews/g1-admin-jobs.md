# Security review: G1 staff job overview in production

Author: the build agent, self-review (not an independent audit). Status: UNVERIFIED by a human reviewer.

## Change

- Migration `0024_job_overview.sql`: `sv_job_overview(p_user_id)`. SECURITY DEFINER, fixed `search_path`, EXECUTE revoked from public and granted to `app_user` only (precedent 0002, 0019, 0023). It checks `auth_is_staff(p_user_id)` itself and raises 42501 for anyone else (including null, an unknown id, an unverified or disabled user). It returns `(queue_name, state, n)` only: no payload, no job id, no workspace id. Before the queue tables exist it returns no rows (plpgsql, `to_regclass`). It changes no data.
- Web: `loadJobOverview(userId)` always asks this function. The old production switch-off (`NODE_ENV`) is gone, because the web login no longer reads the queue tables. Any error shows as "unavailable" with no detail. The page still checks staff first and 404s for everyone else.
- `getJobOverview(pool)` (direct table read) stays for the worker and tests; the web app does not use it.
- No queue client was added to the web app.

## Threats and tests (job-overview.integration.test.ts, real PostgreSQL as `app_user`)

| Threat                                 | Evidence                                                                        |
| -------------------------------------- | ------------------------------------------------------------------------------- |
| Non-staff reads queue counts           | 42501 for a plain user, an unverified staff row, a random id, null              |
| Function open to public                | `has_function_privilege('public', ...)` is false                                |
| Payload or ids leak through the answer | result columns are exactly queue_name, state, n; a payload marker never appears |
| Error text leaks to the page           | web test: failure shows `unavailable`, no message                               |
| Counts wrong                           | one queued job shows `queued: 1`                                                |
| Catalog drift                          | schema test lists the new definer function and migration                        |

## Staff-session binding follow-up

The page now takes the one session returned by `getStaffSession()` and uses its user ID for `loadJobOverview`. No second session lookup in the page. Synthetic page tests assert the exact checked identity reaches the read and that no query occurs without a verified staff session. The database independently repeats the staff check as before; this does not add access or change the result shape.

## Not covered

- Staff roles (read-only vs change) and MFA or a short session for staff are not built: owner decisions on roles and MFA method are open.
- Retry and cancel of jobs from the admin page (system-architecture) are not built.
- Not run against the production host. Whether the production queue schema grants match 0006 is TO VERIFY at deploy time.
