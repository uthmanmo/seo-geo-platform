import { createHash, randomBytes } from "node:crypto";
import type { Pool } from "pg";
import type { MfaPendingStore, PendingSessionInput } from "./mfa-login.ts";

const hash = (token: string): string => createHash("sha256").update(token).digest("hex");

// Pending MFA logins over the SECURITY DEFINER functions of migration 0037 (ADR-004). Only the hash of
// the token is stored. Values are always parameters. Nothing here logs.
export class PgMfaPendingStore implements MfaPendingStore {
  constructor(private readonly pool: Pool) {}

  async create(userId: string, expiresAt: Date): Promise<string> {
    const token = randomBytes(32).toString("base64url");
    await this.pool.query("select auth_mfa_pending_create($1, $2, $3)", [
      hash(token),
      userId,
      expiresAt,
    ]);
    return token;
  }

  async peek(token: string): Promise<{ userId: string } | null> {
    if (typeof token !== "string" || token.length < 20 || token.length > 200) return null;
    const r = await this.pool.query<{ user_id: string }>(
      "select * from auth_mfa_pending_peek($1)",
      [hash(token)],
    );
    const row = r.rows[0];
    return row === undefined ? null : { userId: row.user_id };
  }

  async startTotpSession(token: string, input: PendingSessionInput): Promise<string | null> {
    const result = await this.pool.query<{ id: string | null }>(
      "select auth_start_totp_session($1, $2, $3, $4, $5, $6) as id",
      [hash(token), input.userId, input.tokenHash, input.userAgent, input.ipHash, input.expiresAt],
    );
    return result.rows[0]?.id ?? null;
  }

  async consume(token: string): Promise<boolean> {
    if (typeof token !== "string" || token.length < 20 || token.length > 200) return false;
    const r = await this.pool.query<{ ok: boolean }>("select auth_mfa_pending_consume($1) as ok", [
      hash(token),
    ]);
    return r.rows[0]?.ok === true;
  }
}
