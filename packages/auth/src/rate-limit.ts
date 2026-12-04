import type pg from "pg";

/** One named limit: at most `max` hits per `windowSeconds`, counted per subject. */
export interface RateRule {
  name: string;
  windowSeconds: number;
  max: number;
}

export interface RateResult {
  allowed: boolean;
  /** Seconds until the window ends. Only meaningful when `allowed` is false. */
  retryAfterSeconds: number;
}

export interface RateLimiter {
  hit(rule: RateRule, subject: string): Promise<RateResult>;
}

/**
 * Shared counters in Postgres (migration 0008), so every app instance sees the same count. The
 * subject is a user id or a hashed address, never a raw email or IP. An error from the database
 * is thrown: the caller decides, and for sensitive actions the answer is to refuse.
 */
export class PgRateLimiter implements RateLimiter {
  constructor(private readonly pool: pg.Pool) {}

  async hit(rule: RateRule, subject: string): Promise<RateResult> {
    const r = await this.pool.query<{ allowed: boolean; retry_after_seconds: number }>(
      "select * from rate_limit_hit($1, $2, $3)",
      [`${rule.name}:${subject}`, rule.windowSeconds, rule.max],
    );
    const row = r.rows[0];
    if (row === undefined) throw new Error("rate limit call returned no row");
    return { allowed: row.allowed, retryAfterSeconds: row.retry_after_seconds };
  }
}
