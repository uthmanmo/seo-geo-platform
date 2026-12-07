import type pg from "pg";
import type { FailureResult, ThrottleCheck, ThrottlePolicy, ThrottleStore } from "./throttle.ts";

/**
 * Throttle state in Postgres (migration 0026). The count and the lock are decided in one locked
 * row inside the database, so parallel requests cannot dodge the limit. Keys are keyed hashes made
 * by the auth service. A database error is thrown: login, signup and reset then fail, they never
 * run unthrottled.
 */
export class PgThrottleStore implements ThrottleStore {
  constructor(private readonly pool: pg.Pool) {}

  async check(key: string, nowMs: number): Promise<ThrottleCheck> {
    const r = await this.pool.query<{ retry: number }>(
      "select auth_throttle_check($1, $2) as retry",
      [key, new Date(nowMs)],
    );
    const retry = r.rows[0]?.retry;
    if (retry === undefined) throw new Error("throttle check returned no row");
    return { blocked: retry > 0, retryAfterSeconds: retry };
  }

  async recordFailure(key: string, policy: ThrottlePolicy, nowMs: number): Promise<FailureResult> {
    const r = await this.pool.query<{
      failures: number;
      retry_after_seconds: number;
      just_locked: boolean;
    }>("select * from auth_throttle_fail($1, $2, $3, $4, $5, $6)", [
      key,
      new Date(nowMs),
      policy.maxFailures,
      policy.windowSeconds,
      policy.baseLockSeconds,
      policy.maxLockSeconds,
    ]);
    const row = r.rows[0];
    if (row === undefined) throw new Error("throttle failure call returned no row");
    return {
      blocked: row.retry_after_seconds > 0,
      retryAfterSeconds: row.retry_after_seconds,
      failures: row.failures,
      justLocked: row.just_locked,
    };
  }

  async delete(key: string): Promise<void> {
    await this.pool.query("select auth_throttle_reset($1)", [key]);
  }
}
