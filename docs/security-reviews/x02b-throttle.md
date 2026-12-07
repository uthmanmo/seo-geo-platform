# X02b: shared login, signup and reset throttle

Date: 2026-12-07. Scope: apps/web/lib/auth-service.ts, packages/auth (throttle.ts, pg-throttle.ts, service.ts), migration 0026.

## What changed

The throttle state moved from process memory to Postgres (table `auth_throttle`). Limits now survive a restart and apply across app instances. Policy numbers are unchanged (config.ts: 5 failures per 15 minutes per account, 30 per source address, lock 60 s doubling to 1 h).

## Controls

- The table has RLS on and forced; `app_user` has no privilege on it. Three SECURITY DEFINER functions (check, fail, reset) have a fixed search_path, schema-qualified names, EXECUTE for `app_user` only, and refuse out-of-range arguments with 22023 (same pattern as 0008).
- The count and the lock are decided on one locked row, so parallel requests cannot dodge the limit.
- Keys are keyed hashes made by the auth service (HMAC of address or IP with the server key). No raw email or IP is stored.
- Fail closed: a database error is thrown, so login, signup and reset fail. They never run unthrottled.
- Nothing is deleted. A reset zeroes the counter. Old rows are not cleaned up here (separate reviewed job, like rate_limits).
- The caller passes its clock, so the lock and the auth service use one time source. A caller with app_user rights could pass any time, but app_user is the app itself. No new input comes from a request.

## Negative tests (real Postgres, packages/auth/src/pg-throttle.integration.test.ts)

- app_user cannot select, insert, update or delete the table (42501).
- Empty key, 201-character key, zero max, zero window and a max lock below the base lock are refused (22023).
- 12 parallel failures: exactly one starts the lock, the count reaches 12.
- A second store instance sees an existing lock.
- A database error is thrown and never returns "allowed".
- Same results as the in-memory store over a 12-step sequence (window rollover, doubling, cap).
- All existing auth integration tests now run on the Postgres store (harness).

## Known gaps

- One Postgres round trip per check and per failure (up to 4 on a failed login). Fine at P0 volume. TO VERIFY under load.
- Rows are never removed. Row count grows with distinct keys. Cleanup job is a separate reviewed change.
- Signup counts every attempt against the source address (unchanged behaviour).
