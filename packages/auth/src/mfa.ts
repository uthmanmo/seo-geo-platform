// Item 7 (overnight 2026-12-10): the MFA (TOTP) service. Backend only and dormant: nothing calls it yet
// (the login flow and the screens are not wired; that is a held UI change plus a login change).
// Rules, all covered by tests in mfa.test.ts:
// - The secret is encrypted with the field keyring (AES-256-GCM, bound to the user id) and never leaves
//   this file in clear except once, at enrollment, as the base32 text and otpauth link the user scans.
// - Nothing here logs. Errors carry a fixed code, never a secret, code or hash.
// - A wrong, expired, replayed or malformed code all give the SAME answer ("invalid"). Only a locked
//   account answers "locked", and a locked account refuses even a correct code until the lock ends.
// - Replay: each accepted step counter is stored; a code at or below it is refused, and the store update
//   is atomic, so two parallel requests with the same code cannot both pass.
// - Recovery codes: 10, single use, stored only as SHA-256 of a high-entropy random value.
// - Disabling or regenerating needs a valid code, so a stolen session alone cannot remove the second step.
import type { Keyring } from "@seo-geo/core/crypto";
import { hashToken } from "./tokens.ts";
import {
  generateRecoveryCodes,
  generateTotpSecret,
  base32Encode,
  normalizeRecoveryCode,
  otpauthUri,
  verifyTotp,
} from "./totp.ts";

export const MFA_MAX_FAILURES = 5;
export const MFA_LOCK_MINUTES = 15;

export interface MfaRecord {
  secretEnc: string;
  enabledAt: Date | null;
  /** Highest step counter already accepted. -1 means none. */
  lastCounter: number;
  failedAttempts: number;
  lockedUntil: Date | null;
}

/** Storage surface. Every method that changes state for a replay or a single use must be atomic. */
export interface MfaStore {
  get(userId: string): Promise<MfaRecord | null>;
  /** Stores a not-yet-enabled secret, replacing an older unconfirmed one. False when already enabled. */
  putPending(userId: string, secretEnc: string): Promise<boolean>;
  /** Turns a pending record on, stores the recovery hashes and the first counter. False when not pending. */
  enable(userId: string, counter: number, recoveryHashes: string[], at: Date): Promise<boolean>;
  /** Sets lastCounter only if it is lower than `counter`. True when it was set (not a replay). */
  advanceCounter(userId: string, counter: number): Promise<boolean>;
  /** Adds one failure. Locks until `lockUntil` when the count reaches `max`. Returns the new state. */
  recordFailure(
    userId: string,
    max: number,
    lockUntil: Date,
  ): Promise<{ failedAttempts: number; lockedUntil: Date | null }>;
  clearFailures(userId: string): Promise<void>;
  /** Deletes the hash if present. True when this call removed it (single use, atomic). */
  consumeRecovery(userId: string, hash: string): Promise<boolean>;
  replaceRecovery(userId: string, hashes: string[]): Promise<void>;
  countRecovery(userId: string): Promise<number>;
  remove(userId: string): Promise<void>;
}

export interface MfaDeps {
  store: MfaStore;
  keyring: Keyring;
  issuer: string;
  now?: () => Date;
}

export interface MfaFailure {
  ok: false;
  reason: "invalid" | "locked";
}
export type MfaEnrollStart =
  { ok: true; secret: string; otpauthUri: string } | { ok: false; reason: "already_enabled" };
export type MfaEnrollConfirm =
  { ok: true; recoveryCodes: string[] } | MfaFailure | { ok: false; reason: "not_pending" };
export type MfaVerify =
  { ok: true; method: "totp" | "recovery" } | MfaFailure | { ok: false; reason: "not_enrolled" };
export type MfaSimple = { ok: true } | MfaFailure | { ok: false; reason: "not_enrolled" };
export type MfaRegenerate =
  { ok: true; recoveryCodes: string[] } | MfaFailure | { ok: false; reason: "not_enrolled" };

const aad = (userId: string): string => `user_mfa:secret:${userId}`;

export class MfaService {
  private readonly now: () => Date;
  constructor(private readonly deps: MfaDeps) {
    this.now = deps.now ?? (() => new Date());
  }

  private lockUntil(): Date {
    return new Date(this.now().getTime() + MFA_LOCK_MINUTES * 60_000);
  }

  private isLocked(rec: MfaRecord): boolean {
    return rec.lockedUntil !== null && rec.lockedUntil.getTime() > this.now().getTime();
  }

  private async fail(userId: string): Promise<MfaFailure> {
    const state = await this.deps.store.recordFailure(userId, MFA_MAX_FAILURES, this.lockUntil());
    return { ok: false, reason: state.lockedUntil !== null ? "locked" : "invalid" };
  }

  private secretOf(userId: string, rec: MfaRecord): Buffer | null {
    try {
      return this.deps.keyring.decrypt(rec.secretEnc, aad(userId));
    } catch {
      // Unreadable secret (wrong key, tampering): treated as a failed check, never as a pass.
      return null;
    }
  }

  /** Step 1: makes a secret. Nothing protects the account until confirmEnrollment succeeds. */
  async beginEnrollment(userId: string, accountLabel: string): Promise<MfaEnrollStart> {
    const secret = generateTotpSecret();
    const stored = await this.deps.store.putPending(
      userId,
      this.deps.keyring.encrypt(secret, aad(userId)),
    );
    if (!stored) return { ok: false, reason: "already_enabled" };
    return {
      ok: true,
      secret: base32Encode(secret),
      otpauthUri: otpauthUri({ secret, account: accountLabel, issuer: this.deps.issuer }),
    };
  }

  /** Step 2: the user types the first code from the app. On success MFA is on and recovery codes are shown once. */
  async confirmEnrollment(userId: string, code: unknown): Promise<MfaEnrollConfirm> {
    const rec = await this.deps.store.get(userId);
    if (rec === null) return { ok: false, reason: "not_pending" };
    if (rec.enabledAt !== null) return { ok: false, reason: "not_pending" };
    if (this.isLocked(rec)) return { ok: false, reason: "locked" };
    const secret = this.secretOf(userId, rec);
    const counter = secret === null ? null : verifyTotp(secret, code, this.now());
    if (counter === null) return this.fail(userId);
    const codes = generateRecoveryCodes();
    const done = await this.deps.store.enable(
      userId,
      counter,
      codes.map((c) => hashToken(c)),
      this.now(),
    );
    if (!done) return { ok: false, reason: "not_pending" };
    await this.deps.store.clearFailures(userId);
    return { ok: true, recoveryCodes: codes };
  }

  /** The second step at login, or any "prove it is you" check. Accepts an authenticator code or a recovery code. */
  async verify(userId: string, input: unknown): Promise<MfaVerify> {
    const rec = await this.deps.store.get(userId);
    if (rec === null) return { ok: false, reason: "not_enrolled" };
    if (rec.enabledAt === null) return { ok: false, reason: "not_enrolled" };
    if (this.isLocked(rec)) return { ok: false, reason: "locked" };
    const secret = this.secretOf(userId, rec);
    const counter = secret === null ? null : verifyTotp(secret, input, this.now());
    if (counter !== null) {
      if (counter <= rec.lastCounter || !(await this.deps.store.advanceCounter(userId, counter))) {
        return this.fail(userId); // replay: same answer as a wrong code
      }
      await this.deps.store.clearFailures(userId);
      return { ok: true, method: "totp" };
    }
    const recovery = normalizeRecoveryCode(input);
    if (recovery !== null && (await this.deps.store.consumeRecovery(userId, hashToken(recovery)))) {
      await this.deps.store.clearFailures(userId);
      return { ok: true, method: "recovery" };
    }
    return this.fail(userId);
  }

  /** Turns MFA off. Needs a valid code, so a stolen session alone cannot do it. */
  async disable(userId: string, input: unknown): Promise<MfaSimple> {
    const checked = await this.verify(userId, input);
    if (!checked.ok) return checked;
    await this.deps.store.remove(userId);
    return { ok: true };
  }

  /** Makes a fresh set of 10 recovery codes (the old ones stop working). Needs a valid code. */
  async regenerateRecoveryCodes(userId: string, input: unknown): Promise<MfaRegenerate> {
    const checked = await this.verify(userId, input);
    if (!checked.ok) return checked;
    const codes = generateRecoveryCodes();
    await this.deps.store.replaceRecovery(
      userId,
      codes.map((c) => hashToken(c)),
    );
    return { ok: true, recoveryCodes: codes };
  }

  async status(userId: string): Promise<{ enabled: boolean; recoveryCodesLeft: number }> {
    const rec = await this.deps.store.get(userId);
    if (rec === null) return { enabled: false, recoveryCodesLeft: 0 };
    if (rec.enabledAt === null) return { enabled: false, recoveryCodesLeft: 0 };
    return { enabled: true, recoveryCodesLeft: await this.deps.store.countRecovery(userId) };
  }
}

/** In-memory store for tests and local use. Single process only. */
export class InMemoryMfaStore implements MfaStore {
  private readonly rows = new Map<string, MfaRecord>();
  private readonly recovery = new Map<string, Set<string>>();
  get(userId: string): Promise<MfaRecord | null> {
    const r = this.rows.get(userId);
    return Promise.resolve(r === undefined ? null : { ...r });
  }
  putPending(userId: string, secretEnc: string): Promise<boolean> {
    if (this.rows.get(userId)?.enabledAt != null) return Promise.resolve(false);
    this.rows.set(userId, {
      secretEnc,
      enabledAt: null,
      lastCounter: -1,
      failedAttempts: 0,
      lockedUntil: null,
    });
    return Promise.resolve(true);
  }
  enable(userId: string, counter: number, hashes: string[], at: Date): Promise<boolean> {
    const r = this.rows.get(userId);
    if (r === undefined) return Promise.resolve(false);
    if (r.enabledAt !== null) return Promise.resolve(false);
    r.enabledAt = at;
    r.lastCounter = counter;
    this.recovery.set(userId, new Set(hashes));
    return Promise.resolve(true);
  }
  advanceCounter(userId: string, counter: number): Promise<boolean> {
    const r = this.rows.get(userId);
    if (r === undefined || counter <= r.lastCounter) return Promise.resolve(false);
    r.lastCounter = counter;
    return Promise.resolve(true);
  }
  recordFailure(userId: string, max: number, lockUntil: Date) {
    const r = this.rows.get(userId);
    if (r === undefined) return Promise.resolve({ failedAttempts: 0, lockedUntil: null });
    r.failedAttempts += 1;
    if (r.failedAttempts >= max) {
      r.lockedUntil = lockUntil;
      r.failedAttempts = 0;
    }
    return Promise.resolve({ failedAttempts: r.failedAttempts, lockedUntil: r.lockedUntil });
  }
  clearFailures(userId: string): Promise<void> {
    const r = this.rows.get(userId);
    if (r !== undefined) {
      r.failedAttempts = 0;
      r.lockedUntil = null;
    }
    return Promise.resolve();
  }
  consumeRecovery(userId: string, hash: string): Promise<boolean> {
    return Promise.resolve(this.recovery.get(userId)?.delete(hash) ?? false);
  }
  replaceRecovery(userId: string, hashes: string[]): Promise<void> {
    this.recovery.set(userId, new Set(hashes));
    return Promise.resolve();
  }
  countRecovery(userId: string): Promise<number> {
    return Promise.resolve(this.recovery.get(userId)?.size ?? 0);
  }
  remove(userId: string): Promise<void> {
    this.rows.delete(userId);
    this.recovery.delete(userId);
    return Promise.resolve();
  }
}
