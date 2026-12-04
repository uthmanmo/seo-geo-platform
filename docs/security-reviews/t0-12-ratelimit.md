# Security review: shared rate limits and one connection pool (T0.12 part 2)

Scope: migration `0008_rate_limits.sql`, `PgRateLimiter` in `packages/auth`, `apps/web/lib/{db-pool,rate-limits}.ts`, and the limits on workspace creation, profile save, session revoke, role change and member remove. Reviewer: the author, not independent.

## What it adds

- Table `rate_limits(key, window_start, hits)`, owned by `app_owner`, RLS enabled and forced, no grants to `app_user`.
- One SECURITY DEFINER function `rate_limit_hit(key, window_seconds, max)` with a fixed `search_path`, EXECUTE for `app_user` only (28 definer functions now). It counts a hit in one atomic upsert, starts a new window when the old one has run out, and returns allowed plus seconds to wait. Hits over the limit count but never extend the window.
- Argument checks inside the function: key 1 to 200 characters, window 1 to 86400 seconds, max 1 to 100000, otherwise error 22023.
- Limits per user id: workspace create 5 per hour, profile save 20 and session revoke 30 per 10 minutes, member change 60 per 10 minutes. The numbers are starting values, TO VERIFY.
- Auth, workspaces, credits and the limiter now share one pool (`getPool`, max 10) instead of three pools of 4. This closes the "three pools" open item.

## Fail-closed

If the counter cannot be read the action is refused (`withinLimit` returns false), not allowed without a count. The user sees the rate-limit message.

## Negative tests

- Database (real PostgreSQL, app_user): allows max then refuses with a wait inside the window; keys do not mix; a run-out window starts again; 20 parallel callers with a limit of 5 let exactly 5 through; six kinds of bad arguments give 22023; select, insert, update and delete on the table are refused.
- `PgRateLimiter`: per-subject and per-rule separation; a bad rule throws rather than passes.
- Web: the limiter gets the session user id (not form data); a database error refuses; over the limit, the profile, session, role, remove and create-workspace actions reach no service and show the message.

## Known gaps

- The login and reset throttle (`ThrottleStore`) is still in memory and per process. Its interface is synchronous, so moving it to this table is its own change (open item).
- No cleanup of old `rate_limits` rows (zero-delete rule: needs a reviewed job, T0.13). One small row per key.
- No limit yet on invites per actor, invite accepts, email-sending or credit endpoints (those endpoints are not built or are mocks).
- Fixed windows allow a burst at the boundary (up to twice the limit across two windows). Acceptable for these actions.
- A user can be limited out of their own settings for up to the window; there is no admin override.
- Arabic copy for the three new messages needs native review.
