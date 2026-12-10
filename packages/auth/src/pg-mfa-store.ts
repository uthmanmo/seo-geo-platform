import type { Pool } from "pg";
import type { MfaRecord, MfaStore } from "./mfa.ts";

// MFA storage over the SECURITY DEFINER functions of migration 0034 (ADR-004). The app role has no
// table access. Values are always parameters. Nothing here logs.
export class PgMfaStore implements MfaStore {
  constructor(private readonly pool: Pool) {}

  async get(userId: string): Promise<MfaRecord | null> {
    const r = await this.pool.query<{
      secret_enc: string;
      enabled_at: Date | null;
      last_counter: string;
      failed_attempts: number;
      locked_until: Date | null;
    }>("select * from auth_mfa_get($1)", [userId]);
    const row = r.rows[0];
    if (row === undefined) return null;
    return {
      secretEnc: row.secret_enc,
      enabledAt: row.enabled_at,
      lastCounter: Number(row.last_counter),
      failedAttempts: row.failed_attempts,
      lockedUntil: row.locked_until,
    };
  }

  private async flag(sql: string, params: unknown[]): Promise<boolean> {
    const r = await this.pool.query<{ ok: boolean }>(sql, params);
    return r.rows[0]?.ok === true;
  }

  putPending(userId: string, secretEnc: string): Promise<boolean> {
    return this.flag("select auth_mfa_put_pending($1, $2) as ok", [userId, secretEnc]);
  }

  enable(userId: string, counter: number, recoveryHashes: string[], at: Date): Promise<boolean> {
    return this.flag("select auth_mfa_enable($1, $2, $3, $4) as ok", [
      userId,
      counter,
      recoveryHashes,
      at,
    ]);
  }

  advanceCounter(userId: string, counter: number): Promise<boolean> {
    return this.flag("select auth_mfa_advance_counter($1, $2) as ok", [userId, counter]);
  }

  async recordFailure(
    userId: string,
    max: number,
    lockUntil: Date,
  ): Promise<{ failedAttempts: number; lockedUntil: Date | null }> {
    const r = await this.pool.query<{ failed_attempts: number; locked_until: Date | null }>(
      "select * from auth_mfa_record_failure($1, $2, $3)",
      [userId, max, lockUntil],
    );
    const row = r.rows[0];
    return { failedAttempts: row?.failed_attempts ?? 0, lockedUntil: row?.locked_until ?? null };
  }

  async clearFailures(userId: string): Promise<void> {
    await this.pool.query("select auth_mfa_clear_failures($1)", [userId]);
  }

  consumeRecovery(userId: string, hash: string): Promise<boolean> {
    return this.flag("select auth_mfa_consume_recovery($1, $2) as ok", [userId, hash]);
  }

  async replaceRecovery(userId: string, hashes: string[]): Promise<void> {
    await this.pool.query("select auth_mfa_replace_recovery($1, $2)", [userId, hashes]);
  }

  async countRecovery(userId: string): Promise<number> {
    const r = await this.pool.query<{ n: number }>("select auth_mfa_count_recovery($1) as n", [
      userId,
    ]);
    return r.rows[0]?.n ?? 0;
  }

  async remove(userId: string): Promise<void> {
    await this.pool.query("select auth_mfa_remove($1)", [userId]);
  }
}
