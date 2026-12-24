export type Locale = "ar" | "en";

export interface UserRecord {
  id: string;
  email: string;
  emailVerifiedAt: Date | null;
  passwordHash: string | null;
  displayName: string | null;
  locale: Locale;
  isDisabled: boolean;
}

export interface SessionRecord {
  sessionId: string;
  userId: string;
  totpVerified?: true;
  expiresAt: Date;
  revokedAt: Date | null;
  lastSeenAt: Date;
  isDisabled: boolean;
  emailVerifiedAt: Date | null;
  locale: Locale;
}

export type NumberingSystem = "latn" | "arab";

export interface Preferences {
  displayName: string | null;
  locale: Locale;
  numberingSystem: NumberingSystem;
}

export interface SessionSummary {
  sessionId: string;
  userAgent: string | null;
  createdAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
}

export type EmailTokenPurpose = "verify_email" | "reset_password";

/** The whole database surface of auth. Implemented over the SECURITY DEFINER functions (ADR-004). */
export interface AuthStore {
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  /** Returns the new id, or null when the email is already registered. */
  createUser(input: {
    email: string;
    passwordHash: string | null;
    displayName: string | null;
    locale: Locale;
  }): Promise<string | null>;
  findSession(tokenHash: string): Promise<SessionRecord | null>;
  createSession(input: {
    userId: string;
    tokenHash: string;
    userAgent: string | null;
    ipHash: string | null;
    expiresAt: Date;
  }): Promise<string>;
  touchSession(input: {
    tokenHash: string;
    now: Date;
    idleExpiresAt: Date;
    absoluteSeconds: number;
  }): Promise<Date | null>;
  revokeSession(tokenHash: string): Promise<boolean>;
  revokeAllSessions(userId: string): Promise<number>;
  revokeOtherSessions(userId: string, currentTokenHash: string): Promise<number | null>;
  /** Audit row for one failed sign-in of an existing account (at most one per minute per user). */
  recordLoginFailure(userId: string, ipHash: string | null): Promise<void>;
  getPreferences(userId: string): Promise<Preferences | null>;
  /** False when the user does not exist or is disabled. */
  updateProfile(input: {
    userId: string;
    displayName: string | null;
    locale: Locale;
    numberingSystem: NumberingSystem;
  }): Promise<boolean>;
  /** Active sessions of one user, newest activity first. */
  listSessions(userId: string): Promise<SessionSummary[]>;
  /** True only when the session exists, is active and belongs to userId. */
  revokeSessionById(userId: string, sessionId: string): Promise<boolean>;
  createEmailToken(input: {
    userId: string;
    email: string;
    purpose: EmailTokenPurpose;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void>;
  consumeEmailToken(
    tokenHash: string,
    purpose: EmailTokenPurpose,
  ): Promise<{ userId: string; email: string } | null>;
  markEmailVerified(userId: string, email: string): Promise<boolean>;
  setPassword(userId: string, passwordHash: string | null): Promise<boolean>;
  findOAuthAccount(provider: string, providerAccountId: string): Promise<string | null>;
  /** False when that provider account is already linked. */
  linkOAuthAccount(userId: string, provider: string, providerAccountId: string): Promise<boolean>;
}
