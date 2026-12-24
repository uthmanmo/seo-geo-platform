import type { Pool } from "pg";
import type {
  AuthStore,
  Locale,
  NumberingSystem,
  Preferences,
  SessionRecord,
  SessionSummary,
  UserRecord,
} from "./store.ts";

// The only database access auth has. Every call is a SECURITY DEFINER function; the app role has no
// direct table access (ADR-004). Values are always passed as parameters.

interface UserRow {
  id: string;
  email: string;
  email_verified_at: Date | null;
  password_hash: string | null;
  display_name: string | null;
  locale: Locale;
  is_disabled: boolean;
}

interface SessionRow {
  session_id: string;
  user_id: string;
  totp_verified: unknown;
  expires_at: Date;
  revoked_at: Date | null;
  last_seen_at: Date;
  is_disabled: boolean;
  email_verified_at: Date | null;
  locale: Locale;
}

export class PgAuthStore implements AuthStore {
  constructor(private readonly pool: Pick<Pool, "query">) {}

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const r = await this.pool.query<UserRow>("select * from auth_find_user_by_email($1)", [email]);
    return this.toUser(r.rows[0]);
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const r = await this.pool.query<UserRow>("select * from auth_find_user_by_id($1)", [id]);
    return this.toUser(r.rows[0]);
  }

  private toUser(row: UserRow | undefined): UserRecord | null {
    if (row === undefined) return null;
    return {
      id: row.id,
      email: row.email,
      emailVerifiedAt: row.email_verified_at,
      passwordHash: row.password_hash,
      displayName: row.display_name,
      locale: row.locale,
      isDisabled: row.is_disabled,
    };
  }

  async createUser(input: {
    email: string;
    passwordHash: string | null;
    displayName: string | null;
    locale: Locale;
  }): Promise<string | null> {
    try {
      const r = await this.pool.query<{ id: string }>(
        "select auth_create_user($1, $2, $3, $4) as id",
        [input.email, input.passwordHash, input.displayName, input.locale],
      );
      return r.rows[0]?.id ?? null;
    } catch (error) {
      if ((error as { code?: string }).code === "23505") return null;
      throw error;
    }
  }

  async findSession(tokenHash: string): Promise<SessionRecord | null> {
    const r = await this.pool.query<SessionRow>(
      "select s.*, auth_session_has_totp($1) as totp_verified from auth_find_session($1) s",
      [tokenHash],
    );
    const row = r.rows[0];
    if (row === undefined) return null;
    return {
      sessionId: row.session_id,
      userId: row.user_id,
      ...(row.totp_verified === true ? { totpVerified: true as const } : {}),
      expiresAt: row.expires_at,
      revokedAt: row.revoked_at,
      lastSeenAt: row.last_seen_at,
      isDisabled: row.is_disabled,
      emailVerifiedAt: row.email_verified_at,
      locale: row.locale,
    };
  }

  async createSession(input: {
    userId: string;
    tokenHash: string;
    userAgent: string | null;
    ipHash: string | null;
    expiresAt: Date;
  }): Promise<string> {
    const r = await this.pool.query<{ id: string }>(
      "select auth_create_session($1, $2, $3, $4, $5) as id",
      [input.userId, input.tokenHash, input.userAgent, input.ipHash, input.expiresAt],
    );
    const id = r.rows[0]?.id;
    if (id === undefined) throw new Error("session was not created");
    return id;
  }

  async touchSession(input: {
    tokenHash: string;
    now: Date;
    idleExpiresAt: Date;
    absoluteSeconds: number;
  }): Promise<Date | null> {
    const r = await this.pool.query<{ expires: Date | null }>(
      "select auth_touch_session($1, $2, $3, $4) as expires",
      [input.tokenHash, input.now, input.idleExpiresAt, input.absoluteSeconds],
    );
    return r.rows[0]?.expires ?? null;
  }

  async revokeSession(tokenHash: string): Promise<boolean> {
    const r = await this.pool.query<{ ok: boolean }>("select auth_revoke_session($1) as ok", [
      tokenHash,
    ]);
    return r.rows[0]?.ok ?? false;
  }

  async revokeAllSessions(userId: string): Promise<number> {
    const r = await this.pool.query<{ n: number }>("select auth_revoke_all_sessions($1) as n", [
      userId,
    ]);
    return r.rows[0]?.n ?? 0;
  }

  async revokeOtherSessions(userId: string, currentTokenHash: string): Promise<number | null> {
    const result = await this.pool.query<{ n: number | null }>(
      "select auth_revoke_other_sessions($1, $2) as n",
      [userId, currentTokenHash],
    );
    return result.rows[0]?.n ?? null;
  }

  async recordLoginFailure(userId: string, ipHash: string | null): Promise<void> {
    await this.pool.query("select auth_record_login_failure($1, $2)", [userId, ipHash]);
  }

  async getPreferences(userId: string): Promise<Preferences | null> {
    const r = await this.pool.query<{
      display_name: string | null;
      locale: Locale;
      numbering_system: NumberingSystem;
    }>("select * from auth_get_preferences($1)", [userId]);
    const row = r.rows[0];
    if (row === undefined) return null;
    return {
      displayName: row.display_name,
      locale: row.locale,
      numberingSystem: row.numbering_system,
    };
  }

  async updateProfile(input: {
    userId: string;
    displayName: string | null;
    locale: Locale;
    numberingSystem: NumberingSystem;
  }): Promise<boolean> {
    const r = await this.pool.query<{ ok: boolean }>(
      "select auth_update_profile($1, $2, $3, $4) as ok",
      [input.userId, input.displayName, input.locale, input.numberingSystem],
    );
    return r.rows[0]?.ok ?? false;
  }

  async listSessions(userId: string): Promise<SessionSummary[]> {
    const r = await this.pool.query<{
      session_id: string;
      user_agent: string | null;
      created_at: Date;
      last_seen_at: Date;
      expires_at: Date;
    }>("select * from auth_list_sessions($1)", [userId]);
    return r.rows.map((row) => ({
      sessionId: row.session_id,
      userAgent: row.user_agent,
      createdAt: row.created_at,
      lastSeenAt: row.last_seen_at,
      expiresAt: row.expires_at,
    }));
  }

  async revokeSessionById(userId: string, sessionId: string): Promise<boolean> {
    const r = await this.pool.query<{ ok: boolean }>(
      "select auth_revoke_session_by_id($1, $2) as ok",
      [userId, sessionId],
    );
    return r.rows[0]?.ok ?? false;
  }

  async createEmailToken(input: {
    userId: string;
    email: string;
    purpose: "verify_email" | "reset_password";
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void> {
    await this.pool.query("select auth_create_email_token($1, $2, $3, $4, null, null, $5)", [
      input.userId,
      input.email,
      input.purpose,
      input.tokenHash,
      input.expiresAt,
    ]);
  }

  async consumeEmailToken(
    tokenHash: string,
    purpose: "verify_email" | "reset_password",
  ): Promise<{ userId: string; email: string } | null> {
    const r = await this.pool.query<{ user_id: string | null; email: string }>(
      "select * from auth_consume_email_token($1, $2)",
      [tokenHash, purpose],
    );
    const row = r.rows[0];
    if (row?.user_id === null || row === undefined) return null;
    return { userId: row.user_id, email: row.email };
  }

  async markEmailVerified(userId: string, email: string): Promise<boolean> {
    const r = await this.pool.query<{ ok: boolean }>(
      "select auth_mark_email_verified($1, $2) as ok",
      [userId, email],
    );
    return r.rows[0]?.ok ?? false;
  }

  async setPassword(userId: string, passwordHash: string | null): Promise<boolean> {
    const r = await this.pool.query<{ ok: boolean }>("select auth_set_password($1, $2) as ok", [
      userId,
      passwordHash,
    ]);
    return r.rows[0]?.ok ?? false;
  }

  async findOAuthAccount(provider: string, providerAccountId: string): Promise<string | null> {
    const r = await this.pool.query<{ user_id: string }>(
      "select * from auth_find_oauth_account($1, $2)",
      [provider, providerAccountId],
    );
    return r.rows[0]?.user_id ?? null;
  }

  async linkOAuthAccount(
    userId: string,
    provider: string,
    providerAccountId: string,
  ): Promise<boolean> {
    const r = await this.pool.query<{ id: string | null }>(
      "select auth_link_oauth_account($1, $2, $3) as id",
      [userId, provider, providerAccountId],
    );
    return r.rows[0]?.id !== null && r.rows[0]?.id !== undefined;
  }
}
