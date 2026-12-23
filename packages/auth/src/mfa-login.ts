// MFA at login (item 7, wiring slice). A gate on the password login: when a gate is wired into
// AuthService and the user has MFA on, a correct password does NOT start a session; it returns a
// single-use pending token instead, and completeMfaLogin trades that token plus a second-factor code
// for the session. The default is a no-op: with no `mfa` dep, login behaves exactly as before. HTTP
// wiring and screens come later (screens are held UI), so nothing user-facing changes in this slice.
import { createHash, randomUUID } from "node:crypto";
import type { MfaService } from "./mfa.ts";

/** Seconds a pending token stays valid. Short: it only needs to cover typing a code. */
export const MFA_PENDING_SECONDS = 300;

export interface LoginMfa {
  /** Whether this user must pass a second factor before a session starts. */
  required(userId: string): Promise<boolean>;
  /** Check a second-factor code. Same contract as MfaService.verify (ok plus its own lockout). */
  verify(userId: string, code: unknown): Promise<{ ok: boolean; method?: "totp" | "recovery" }>;
}

export interface PendingSessionInput {
  userId: string;
  tokenHash: string;
  userAgent: string | null;
  ipHash: string | null;
  expiresAt: Date;
}

/** Single-use pending-login tokens, keyed by hash like sessions. */
export interface MfaPendingStore {
  create(userId: string, expiresAt: Date): Promise<string>;
  /** Reads the token without spending it. Null when it is unknown, used or expired. */
  peek(token: string): Promise<{ userId: string } | null>;
  /** Spends the token. True for exactly one caller. */
  consume(token: string): Promise<boolean>;
  /** Trust boundary: called only after the app accepts TOTP for the pending user. */
  startTotpSession?(token: string, input: PendingSessionInput): Promise<string | null>;
}

const hash = (token: string): string => createHash("sha256").update(token).digest("hex");

/** Process-local pending store. Fine for one process; a Postgres store comes with the HTTP wiring. */
export class InMemoryMfaPendingStore implements MfaPendingStore {
  private readonly pending = new Map<string, { userId: string; expiresAt: Date }>();
  constructor(private readonly now: () => Date = () => new Date()) {}

  create(userId: string, expiresAt: Date): Promise<string> {
    const token = randomUUID() + randomUUID();
    this.pending.set(hash(token), { userId, expiresAt });
    return Promise.resolve(token);
  }

  peek(token: string): Promise<{ userId: string } | null> {
    const row = this.pending.get(hash(token));
    if (row === undefined || row.expiresAt.getTime() <= this.now().getTime())
      return Promise.resolve(null);
    return Promise.resolve({ userId: row.userId });
  }

  consume(token: string): Promise<boolean> {
    const key = hash(token);
    const row = this.pending.get(key);
    if (row === undefined) return Promise.resolve(false);
    this.pending.delete(key);
    return Promise.resolve(row.expiresAt.getTime() > this.now().getTime());
  }
}

/** Adapter: the MfaService of migration 0034 as a login gate. */
export function mfaGateFromService(mfa: MfaService): LoginMfa {
  return {
    required: async (userId) => (await mfa.status(userId)).enabled,
    verify: (userId, code) => mfa.verify(userId, code),
  };
}
