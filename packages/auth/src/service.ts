import { z } from "zod";
import { loginBody, signupBody } from "@seo-geo/core/contracts/auth";
import {
  InMemoryMfaPendingStore,
  MFA_PENDING_SECONDS,
  type LoginMfa,
  type MfaPendingStore,
  type PendingSessionInput,
} from "./mfa-login.ts";
import type { AuthConfig } from "./config.ts";
import type { AuthMailer, MailTarget } from "./mailer.ts";
import type { OAuthProfile } from "./oauth.ts";
import {
  checkPassword,
  type BreachedPasswordChecker,
  type PasswordHasher,
  type PasswordProblem,
} from "./password.ts";
import type {
  AuthStore,
  EmailTokenPurpose,
  Locale,
  NumberingSystem,
  Preferences,
  SessionSummary,
  UserRecord,
} from "./store.ts";
import { Throttle, type ThrottleStore } from "./throttle.ts";
import { generateToken, hashToken, keyedHash, looksLikeToken } from "./tokens.ts";

// Auth flows. Pure logic over ports (store, mailer, hasher, clock), so every rule is testable
// without HTTP. Sessions and tokens are first-party code by the owner's decision (Dec 4 2026, see
// ADR-008). Hashing and crypto primitives come from libraries.

export interface BotChallenge {
  verify(token: string | undefined, ip: string | undefined): Promise<boolean>;
}

export interface AuthDeps {
  store: AuthStore;
  mailer: AuthMailer;
  hasher: PasswordHasher;
  breached: BreachedPasswordChecker;
  config: AuthConfig;
  throttleStore: ThrottleStore;
  /** Server secret used to hash client IPs. Comes from AUTH_SECRET. */
  ipHashKey: string;
  now?: () => Date;
  bot?: BotChallenge;
  /**
   * Second factor at login. Left out (the default), login is unchanged: a correct password starts the
   * session. Wired in, an enrolled user gets a pending token instead of a session, and completes with
   * completeMfaLogin. See mfa-login.ts.
   */
  mfa?: LoginMfa;
  /** Where pending-login tokens live. Defaults to an in-memory store. */
  mfaPending?: MfaPendingStore;
}

export interface RequestInfo {
  ip?: string | undefined;
  userAgent?: string | undefined;
}

export type SignupResult =
  | { ok: true }
  | {
      ok: false;
      error: "validation";
      field: "password" | "email" | "name" | "terms" | "bot";
      problem?: PasswordProblem;
    }
  | { ok: false; error: "rate_limited"; retryAfterSeconds: number };

export type LoginResult =
  | {
      ok: true;
      token: string;
      sessionId: string;
      userId: string;
      emailVerified: boolean;
      expiresAt: Date;
    }
  | { ok: false; error: "invalid" }
  | { ok: false; error: "validation" }
  | { ok: false; error: "rate_limited"; retryAfterSeconds: number }
  | { ok: false; error: "mfa_required"; pendingToken: string };

export interface SessionInfo {
  sessionId: string;
  userId: string;
  emailVerified: boolean;
  totpVerified?: true;
  locale: Locale;
}

export type SimpleResult =
  | { ok: true }
  | {
      ok: false;
      error: "invalid" | "validation" | "rate_limited";
      retryAfterSeconds?: number;
      problem?: PasswordProblem;
    };

export type ProfileResult =
  | { ok: true }
  | { ok: false; error: "unauthenticated" }
  | { ok: false; error: "validation"; field: "displayName" | "locale" | "numberingSystem" };

/** The identity part of a data export. No password hash, no token hash, no hashed IP. */
export interface AccountExport {
  user: {
    id: string;
    email: string;
    emailVerifiedAt: string | null;
    displayName: string | null;
    locale: Locale;
    numberingSystem: NumberingSystem;
  };
  sessions: {
    sessionId: string;
    userAgent: string | null;
    createdAt: string;
    lastSeenAt: string;
    expiresAt: string;
    current: boolean;
  }[];
}

export type AccountExportResult =
  | { ok: true; userId: string; account: AccountExport }
  | {
      ok: false;
      error: "unauthenticated" | "invalid" | "no_password" | "rate_limited";
      retryAfterSeconds?: number;
    };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Computed once per process: an Argon2 hash of a throwaway string. Verifying against it when the
// account does not exist makes the unknown-account and wrong-password paths cost the same.
const DUMMY_PASSWORD = "dummy-password-for-timing-equalisation";

export class AuthService {
  private readonly now: () => Date;
  private readonly accountThrottle: Throttle;
  private readonly ipThrottle: Throttle;
  private readonly mfaPending: MfaPendingStore;
  private dummyHash: Promise<string> | undefined;

  constructor(private readonly deps: AuthDeps) {
    this.now = deps.now ?? (() => new Date());
    this.mfaPending = deps.mfaPending ?? new InMemoryMfaPendingStore(this.now);
    const clock = (): number => this.now().getTime();
    this.accountThrottle = new Throttle(deps.throttleStore, deps.config.throttle, clock);
    this.ipThrottle = new Throttle(deps.throttleStore, deps.config.ipThrottle, clock);
  }

  private dummy(): Promise<string> {
    this.dummyHash ??= this.deps.hasher.hash(DUMMY_PASSWORD);
    return this.dummyHash;
  }

  private ipKey(info: RequestInfo): string {
    return `ip:${keyedHash(this.deps.ipHashKey, info.ip ?? "unknown")}`;
  }

  private accountKey(scope: string, email: string): string {
    return `${scope}:${keyedHash(this.deps.ipHashKey, email.toLowerCase())}`;
  }

  private target(user: Pick<UserRecord, "email" | "displayName" | "locale">): MailTarget {
    return { email: user.email, name: user.displayName ?? user.email, locale: user.locale };
  }

  /** Mail problems are swallowed on purpose: a response must not depend on whether the mail provider worked. */
  private async safely(task: () => Promise<void>): Promise<void> {
    try {
      await task();
    } catch {
      // Intentionally ignored. Logging with redaction is T0.13.
    }
  }

  private async issueEmailToken(
    user: UserRecord,
    purpose: EmailTokenPurpose,
    ttlSeconds: number,
  ): Promise<string> {
    const token = generateToken();
    await this.deps.store.createEmailToken({
      userId: user.id,
      email: user.email,
      purpose,
      tokenHash: hashToken(token),
      expiresAt: new Date(this.now().getTime() + ttlSeconds * 1000),
    });
    return token;
  }

  // ---- signup -------------------------------------------------------------------------------

  /** The same result for a new address and a registered one, so the response cannot enumerate accounts. */
  async signup(input: unknown, info: RequestInfo = {}, botToken?: string): Promise<SignupResult> {
    const ipCheck = await this.ipThrottle.check(this.ipKey(info));
    if (ipCheck.blocked)
      return { ok: false, error: "rate_limited", retryAfterSeconds: ipCheck.retryAfterSeconds };
    const parsed = signupBody.safeParse(input);
    if (!parsed.success) {
      const field = String(parsed.error.issues[0]?.path[0] ?? "");
      return {
        ok: false,
        error: "validation",
        field:
          field === "password"
            ? "password"
            : field === "email"
              ? "email"
              : field === "name"
                ? "name"
                : "terms",
      };
    }
    if (this.deps.bot !== undefined && !(await this.deps.bot.verify(botToken, info.ip))) {
      return { ok: false, error: "validation", field: "bot" };
    }
    // Signups count against the source address so one client cannot create unlimited accounts.
    await this.ipThrottle.recordFailure(this.ipKey(info));
    const { email, name, password, locale } = parsed.data;
    const normalizedEmail = email.trim().toLowerCase();
    const problem = await checkPassword(
      password,
      { email: normalizedEmail },
      this.deps.config,
      this.deps.breached,
    );
    if (problem !== null) return { ok: false, error: "validation", field: "password", problem };

    // Hash first on both paths so timing does not reveal whether the address exists.
    const passwordHash = await this.deps.hasher.hash(password);
    const existing = await this.deps.store.findUserByEmail(normalizedEmail);
    if (existing !== null) {
      await this.safely(() => this.deps.mailer.sendSignupExisting(this.target(existing)));
      return { ok: true };
    }
    const userId = await this.deps.store.createUser({
      email: normalizedEmail,
      passwordHash,
      displayName: name,
      locale,
    });
    if (userId === null) {
      // Lost a race with another signup for the same address: treat as existing.
      return { ok: true };
    }
    const user: UserRecord = {
      id: userId,
      email: normalizedEmail,
      emailVerifiedAt: null,
      passwordHash,
      displayName: name,
      locale,
      isDisabled: false,
    };
    const token = await this.issueEmailToken(
      user,
      "verify_email",
      this.deps.config.verifyTokenTtlSeconds,
    );
    await this.safely(() =>
      this.deps.mailer.sendVerify(this.target(user), token, this.deps.config.verifyTokenTtlSeconds),
    );
    return { ok: true };
  }

  // ---- email verification -------------------------------------------------------------------

  async verifyEmail(token: unknown): Promise<SimpleResult> {
    if (!looksLikeToken(token)) return { ok: false, error: "invalid" };
    const consumed = await this.deps.store.consumeEmailToken(hashToken(token), "verify_email");
    if (consumed === null) return { ok: false, error: "invalid" };
    const marked = await this.deps.store.markEmailVerified(consumed.userId, consumed.email);
    return marked ? { ok: true } : { ok: false, error: "invalid" };
  }

  /**
   * Sends a fresh verification link. The answer is the same for an unknown address, an already verified
   * one, a disabled account and a real pending one, so it cannot enumerate accounts. Every request counts
   * against the account and the source address (same limits as password reset), so it cannot flood an inbox.
   * Mail goes through the mailer port: with no SMTP configured nothing is sent.
   */
  async resendVerification(emailInput: unknown, info: RequestInfo = {}): Promise<SimpleResult> {
    const parsed = z.email().safeParse(emailInput);
    if (!parsed.success) return { ok: false, error: "validation" };
    const email = parsed.data.trim().toLowerCase();
    const accountKey = this.accountKey("resend", email);
    const ipKey = this.ipKey(info);
    const blocked = (
      await Promise.all([this.accountThrottle.check(accountKey), this.ipThrottle.check(ipKey)])
    ).find((c) => c.blocked);
    if (blocked !== undefined)
      return { ok: false, error: "rate_limited", retryAfterSeconds: blocked.retryAfterSeconds };
    await this.accountThrottle.recordFailure(accountKey);
    await this.ipThrottle.recordFailure(ipKey);
    const user = await this.deps.store.findUserByEmail(email);
    if (user !== null && !user.isDisabled && user.emailVerifiedAt === null) {
      const token = await this.issueEmailToken(
        user,
        "verify_email",
        this.deps.config.verifyTokenTtlSeconds,
      );
      await this.safely(() =>
        this.deps.mailer.sendVerify(
          this.target(user),
          token,
          this.deps.config.verifyTokenTtlSeconds,
        ),
      );
    }
    return { ok: true };
  }

  // ---- login --------------------------------------------------------------------------------

  async login(input: unknown, info: RequestInfo = {}): Promise<LoginResult> {
    const parsed = loginBody.safeParse(input);
    if (!parsed.success) return { ok: false, error: "validation" };
    const email = parsed.data.email.trim().toLowerCase();
    const accountKey = this.accountKey("login", email);
    const ipKey = this.ipKey(info);
    const blocked = (
      await Promise.all([this.accountThrottle.check(accountKey), this.ipThrottle.check(ipKey)])
    ).find((c) => c.blocked);
    if (blocked !== undefined)
      return { ok: false, error: "rate_limited", retryAfterSeconds: blocked.retryAfterSeconds };

    const user = await this.deps.store.findUserByEmail(email);
    const hashToCheck = user?.passwordHash ?? (await this.dummy());
    const passwordOk = await this.deps.hasher.verify(hashToCheck, parsed.data.password);
    const accepted = user !== null && user.passwordHash !== null && passwordOk && !user.isDisabled;
    if (!accepted) {
      const account = await this.accountThrottle.recordFailure(accountKey);
      await this.ipThrottle.recordFailure(ipKey);
      if (user !== null) {
        // Only an existing account gets a row, so unknown addresses are not recorded. A failure to
        // write the row never changes the answer the caller sees.
        const ipHash = info.ip === undefined ? null : keyedHash(this.deps.ipHashKey, info.ip);
        await this.safely(() => this.deps.store.recordLoginFailure(user.id, ipHash));
      }
      if (account.justLocked && user !== null) {
        await this.safely(() =>
          this.deps.mailer.sendLockout(this.target(user), account.retryAfterSeconds, this.now()),
        );
      }
      return { ok: false, error: "invalid" };
    }
    await this.accountThrottle.reset(accountKey);
    if (this.deps.hasher.needsRehash(user.passwordHash ?? "")) {
      await this.deps.store.setPassword(user.id, await this.deps.hasher.hash(parsed.data.password));
    }
    if (this.deps.mfa !== undefined && (await this.deps.mfa.required(user.id))) {
      const pendingToken = await this.mfaPending.create(
        user.id,
        new Date(this.now().getTime() + MFA_PENDING_SECONDS * 1000),
      );
      return { ok: false, error: "mfa_required", pendingToken };
    }
    return this.startSession(user.id, user.emailVerifiedAt !== null, info);
  }

  /** Email address of a user, for labels such as the authenticator entry name. Null when unknown. */
  async accountEmail(userId: string): Promise<string | null> {
    const user = await this.deps.store.findUserById(userId);
    return user === null ? null : user.email;
  }

  /**
   * The second step of login for an MFA user: a pending token (single-use, short-lived) plus a code.
   * Wrong codes are counted and locked by the MfaService behind the gate. Only a pass starts a session.
   */
  async completeMfaLogin(
    pendingToken: unknown,
    code: unknown,
    info: RequestInfo = {},
  ): Promise<LoginResult> {
    if (this.deps.mfa === undefined || typeof pendingToken !== "string" || pendingToken === "")
      return { ok: false, error: "invalid" };
    const pending = await this.mfaPending.peek(pendingToken);
    if (pending === null) return { ok: false, error: "invalid" };
    // A wrong code leaves the token usable until it expires: the MFA lockout limits guessing, and the
    // user can retype the code without the password. Only a pass spends the token, exactly once.
    const verified = await this.deps.mfa.verify(pending.userId, code);
    if (!verified.ok) return { ok: false, error: "invalid" };
    const user = await this.deps.store.findUserById(pending.userId);
    if (user === null || user.isDisabled) return { ok: false, error: "invalid" };
    const pendingStore = this.mfaPending;
    const startTotpSession = pendingStore.startTotpSession?.bind(pendingStore);
    if (verified.method === "totp" && startTotpSession !== undefined) {
      return this.startSession(user.id, user.emailVerifiedAt !== null, info, (input) =>
        startTotpSession(pendingToken, input),
      );
    }
    if (!(await pendingStore.consume(pendingToken))) return { ok: false, error: "invalid" };
    return this.startSession(user.id, user.emailVerifiedAt !== null, info);
  }

  /** Always issues a NEW token. A token the client sent is never reused or accepted (session fixation). */
  private async startSession(
    userId: string,
    emailVerified: boolean,
    info: RequestInfo,
    create: (input: PendingSessionInput) => Promise<string | null> = (input) =>
      this.deps.store.createSession(input),
  ): Promise<LoginResult> {
    const token = generateToken();
    const { sessionIdleSeconds, sessionAbsoluteSeconds } = this.deps.config;
    const expiresAt = new Date(
      this.now().getTime() + Math.min(sessionIdleSeconds, sessionAbsoluteSeconds) * 1000,
    );
    const sessionId = await create({
      userId,
      tokenHash: hashToken(token),
      userAgent: info.userAgent?.slice(0, 300) ?? null,
      ipHash: info.ip === undefined ? null : keyedHash(this.deps.ipHashKey, info.ip),
      expiresAt,
    });
    if (sessionId === null) return { ok: false, error: "invalid" };
    return { ok: true, token, sessionId, userId, emailVerified, expiresAt };
  }

  // ---- sessions -----------------------------------------------------------------------------

  /** Returns the session for a cookie value, or null. Extends the sliding expiry, capped by the absolute lifetime. */
  async validateSession(token: unknown): Promise<SessionInfo | null> {
    if (!looksLikeToken(token)) return null;
    const tokenHash = hashToken(token);
    const session = await this.deps.store.findSession(tokenHash);
    const at = this.now();
    if (session === null) return null;
    if (session.revokedAt !== null || session.isDisabled || session.expiresAt <= at) return null;
    const { sessionIdleSeconds, sessionAbsoluteSeconds, sessionTouchIntervalSeconds } =
      this.deps.config;
    if (at.getTime() - session.lastSeenAt.getTime() >= sessionTouchIntervalSeconds * 1000) {
      const expires = await this.deps.store.touchSession({
        tokenHash,
        now: at,
        idleExpiresAt: new Date(at.getTime() + sessionIdleSeconds * 1000),
        absoluteSeconds: sessionAbsoluteSeconds,
      });
      if (expires === null) return null;
    }
    return {
      sessionId: session.sessionId,
      userId: session.userId,
      emailVerified: session.emailVerifiedAt !== null,
      ...(session.totpVerified === true ? { totpVerified: true as const } : {}),
      locale: session.locale,
    };
  }

  async logout(token: unknown): Promise<void> {
    if (!looksLikeToken(token)) return;
    await this.deps.store.revokeSession(hashToken(token));
  }

  /** Revokes every session of the user behind this cookie. Needs a valid session. */
  async logoutAll(token: unknown): Promise<{ ok: true; revoked: number } | { ok: false }> {
    const session = await this.validateSession(token);
    if (session === null) return { ok: false };
    return { ok: true, revoked: await this.deps.store.revokeAllSessions(session.userId) };
  }

  // ---- settings ------------------------------------------------------------------------------
  // Every method takes the session cookie value and finds the user from it. A user id is never
  // accepted from the caller, so one user cannot act on another's profile or sessions.

  async getPreferences(token: unknown): Promise<Preferences | null> {
    const session = await this.validateSession(token);
    if (session === null) return null;
    return this.deps.store.getPreferences(session.userId);
  }

  async updateProfile(token: unknown, input: unknown): Promise<ProfileResult> {
    const session = await this.validateSession(token);
    if (session === null) return { ok: false, error: "unauthenticated" };
    const body =
      typeof input === "object" && input !== null ? (input as Record<string, unknown>) : {};
    const name = typeof body.displayName === "string" ? body.displayName.trim() : "";
    if (name.length < 1 || name.length > 100)
      return { ok: false, error: "validation", field: "displayName" };
    if (body.locale !== "ar" && body.locale !== "en")
      return { ok: false, error: "validation", field: "locale" };
    if (body.numberingSystem !== "latn" && body.numberingSystem !== "arab")
      return { ok: false, error: "validation", field: "numberingSystem" };
    const saved = await this.deps.store.updateProfile({
      userId: session.userId,
      displayName: name,
      locale: body.locale,
      numberingSystem: body.numberingSystem,
    });
    return saved ? { ok: true } : { ok: false, error: "unauthenticated" };
  }

  /** Active sessions of the signed-in user. `current` marks the one behind this cookie. */
  async listSessions(token: unknown): Promise<(SessionSummary & { current: boolean })[] | null> {
    const session = await this.validateSession(token);
    if (session === null) return null;
    const rows = await this.deps.store.listSessions(session.userId);
    return rows.map((row) => ({ ...row, current: row.sessionId === session.sessionId }));
  }

  /** Same answer (false) for a session that is not yours and one that does not exist. */
  async revokeSessionById(token: unknown, sessionId: unknown): Promise<boolean> {
    const session = await this.validateSession(token);
    if (session === null || typeof sessionId !== "string" || !UUID.test(sessionId)) return false;
    return this.deps.store.revokeSessionById(session.userId, sessionId);
  }

  /** End the other active sessions of this verified account, keeping the exact cookie session. */
  async revokeOtherSessions(
    token: unknown,
  ): Promise<{ ok: true; revoked: number } | { ok: false }> {
    if (!looksLikeToken(token)) return { ok: false };
    const current = await this.validateSession(token);
    if (current?.emailVerified !== true) return { ok: false };
    const revoked = await this.deps.store.revokeOtherSessions(current.userId, hashToken(token));
    return revoked === null ? { ok: false } : { ok: true, revoked };
  }

  // ---- data export (X05a) -------------------------------------------------------------------

  /**
   * Asks for the password again, then returns the signed-in user's own identity data. The user id
   * comes from the session, never from the caller. Wrong passwords are throttled per account and
   * count like login failures. An account with no password (sign-in with a provider only) cannot
   * confirm and is refused with "no_password".
   */
  async exportAccount(token: unknown, password: unknown): Promise<AccountExportResult> {
    const session = await this.validateSession(token);
    if (session === null) return { ok: false, error: "unauthenticated" };
    if (typeof password !== "string" || password === "" || password.length > 1024)
      return { ok: false, error: "invalid" };
    const key = this.accountKey("export", session.userId);
    const check = await this.accountThrottle.check(key);
    if (check.blocked)
      return { ok: false, error: "rate_limited", retryAfterSeconds: check.retryAfterSeconds };
    const user = await this.deps.store.findUserById(session.userId);
    if (user === null || user.isDisabled) return { ok: false, error: "unauthenticated" };
    if (user.passwordHash === null) return { ok: false, error: "no_password" };
    const ok = await this.deps.hasher.verify(user.passwordHash, password);
    if (!ok) {
      await this.accountThrottle.recordFailure(key);
      return { ok: false, error: "invalid" };
    }
    await this.accountThrottle.reset(key);
    const [preferences, sessions] = await Promise.all([
      this.deps.store.getPreferences(user.id),
      this.deps.store.listSessions(user.id),
    ]);
    return {
      ok: true,
      userId: user.id,
      account: {
        user: {
          id: user.id,
          email: user.email,
          emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
          displayName: preferences?.displayName ?? user.displayName,
          locale: preferences?.locale ?? user.locale,
          numberingSystem: preferences?.numberingSystem ?? "latn",
        },
        sessions: sessions.map((row) => ({
          sessionId: row.sessionId,
          userAgent: row.userAgent,
          createdAt: row.createdAt.toISOString(),
          lastSeenAt: row.lastSeenAt.toISOString(),
          expiresAt: row.expiresAt.toISOString(),
          current: row.sessionId === session.sessionId,
        })),
      },
    };
  }

  // ---- password reset -----------------------------------------------------------------------

  /** Same result whether or not the address exists. Throttled per address and per source. */
  async requestPasswordReset(emailInput: unknown, info: RequestInfo = {}): Promise<SimpleResult> {
    const parsed = z.email().safeParse(emailInput);
    if (!parsed.success) return { ok: false, error: "validation" };
    const email = parsed.data.trim().toLowerCase();
    const accountKey = this.accountKey("reset", email);
    const ipKey = this.ipKey(info);
    const blocked = (
      await Promise.all([this.accountThrottle.check(accountKey), this.ipThrottle.check(ipKey)])
    ).find((c) => c.blocked);
    if (blocked !== undefined)
      return { ok: false, error: "rate_limited", retryAfterSeconds: blocked.retryAfterSeconds };
    // Every request counts, so mail cannot be used to flood one inbox.
    await this.accountThrottle.recordFailure(accountKey);
    await this.ipThrottle.recordFailure(ipKey);
    const user = await this.deps.store.findUserByEmail(email);
    if (user !== null && !user.isDisabled) {
      const token = await this.issueEmailToken(
        user,
        "reset_password",
        this.deps.config.resetTokenTtlSeconds,
      );
      await this.safely(() =>
        this.deps.mailer.sendReset(this.target(user), token, this.deps.config.resetTokenTtlSeconds),
      );
    }
    return { ok: true };
  }

  /** Single use. On success every session of the user is revoked, so a stolen session dies with the old password. */
  async resetPassword(token: unknown, newPassword: unknown): Promise<SimpleResult> {
    if (!looksLikeToken(token) || typeof newPassword !== "string")
      return { ok: false, error: "invalid" };
    // Validate the new password BEFORE consuming the token, so a typo does not burn the link.
    // The address is not known until the token is consumed, so the "contains your email" rule is not applied here.
    const problem = await checkPassword(
      newPassword,
      { email: "" },
      this.deps.config,
      this.deps.breached,
    );
    if (problem !== null) return { ok: false, error: "validation", problem };
    const consumed = await this.deps.store.consumeEmailToken(hashToken(token), "reset_password");
    if (consumed === null) return { ok: false, error: "invalid" };
    const passwordHash = await this.deps.hasher.hash(newPassword);
    if (!(await this.deps.store.setPassword(consumed.userId, passwordHash)))
      return { ok: false, error: "invalid" };
    // The link proves control of the address, so it also verifies it (no-op if the address changed meanwhile).
    await this.deps.store.markEmailVerified(consumed.userId, consumed.email);
    await this.deps.store.revokeAllSessions(consumed.userId);
    const user = await this.deps.store.findUserByEmail(consumed.email);
    if (user !== null)
      await this.safely(() => this.deps.mailer.sendPasswordChanged(this.target(user), this.now()));
    return { ok: true };
  }

  // ---- OAuth (provider interface, mocked IdP in tests) --------------------------------------

  async loginWithOAuth(profile: OAuthProfile, info: RequestInfo = {}): Promise<LoginResult> {
    if (!profile.emailVerified || profile.providerAccountId === "")
      return { ok: false, error: "invalid" };
    const email = profile.email.trim().toLowerCase();
    const linkedUserId = await this.deps.store.findOAuthAccount(
      profile.provider,
      profile.providerAccountId,
    );
    if (linkedUserId !== null) {
      // The link is by provider account id. A disabled user cannot sign in by any route.
      const linked = await this.deps.store.findUserById(linkedUserId);
      if (linked === null || linked.isDisabled) return { ok: false, error: "invalid" };
      return this.startSession(linkedUserId, true, info);
    }
    const existing = await this.deps.store.findUserByEmail(email);
    if (existing !== null) {
      if (existing.isDisabled) return { ok: false, error: "invalid" };
      if (existing.emailVerifiedAt === null) {
        // Pre-hijack defence: someone may have registered this address with their own password before
        // the real owner proved it. Taking over the account drops that password and every session.
        await this.deps.store.setPassword(existing.id, null);
        await this.deps.store.revokeAllSessions(existing.id);
        await this.deps.store.markEmailVerified(existing.id, existing.email);
      }
      if (
        !(await this.deps.store.linkOAuthAccount(
          existing.id,
          profile.provider,
          profile.providerAccountId,
        ))
      ) {
        return { ok: false, error: "invalid" };
      }
      return this.startSession(existing.id, true, info);
    }
    const userId = await this.deps.store.createUser({
      email,
      passwordHash: null,
      displayName: profile.name,
      locale: "ar",
    });
    if (userId === null) return { ok: false, error: "invalid" };
    await this.deps.store.markEmailVerified(userId, email);
    if (
      !(await this.deps.store.linkOAuthAccount(userId, profile.provider, profile.providerAccountId))
    ) {
      return { ok: false, error: "invalid" };
    }
    return this.startSession(userId, true, info);
  }
}
