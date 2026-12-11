export { createAuthConfig, defaultAuthConfig, type AuthConfig } from "./config.ts";
export {
  AuthService,
  type AccountExport,
  type AccountExportResult,
  type AuthDeps,
  type BotChallenge,
  type LoginResult,
  type RequestInfo,
  type ProfileResult,
  type SessionInfo,
  type SignupResult,
  type SimpleResult,
} from "./service.ts";
export {
  createAuthHandlers,
  readCookie,
  serializeSessionCookie,
  type AuthHandlerOptions,
} from "./http.ts";
export { createProviderMailer, type AuthMailer, type MailTarget } from "./mailer.ts";
export { PgAuthStore } from "./pg-store.ts";
export { PgRateLimiter, type RateLimiter, type RateResult, type RateRule } from "./rate-limit.ts";
export type {
  AuthStore,
  EmailTokenPurpose,
  Locale,
  NumberingSystem,
  Preferences,
  SessionRecord,
  SessionSummary,
  UserRecord,
} from "./store.ts";
export { PgThrottleStore } from "./pg-throttle.ts";
export { InMemoryThrottleStore, Throttle, type ThrottleStore } from "./throttle.ts";
export {
  LocalListBreachedChecker,
  checkPassword,
  createArgon2Hasher,
  type BreachedPasswordChecker,
  type PasswordHasher,
  type PasswordProblem,
} from "./password.ts";
export {
  createOAuthRequest,
  stateMatches,
  type OAuthProfile,
  type OAuthProvider,
  type OAuthRequest,
} from "./oauth.ts";
export { generateToken, hashToken, keyedHash, looksLikeToken } from "./tokens.ts";
export {
  InMemoryMfaStore,
  MFA_LOCK_MINUTES,
  MFA_MAX_FAILURES,
  MfaService,
  type MfaDeps,
  type MfaRecord,
  type MfaStore,
} from "./mfa.ts";
export { PgMfaStore } from "./pg-mfa-store.ts";
export { PgMfaPendingStore } from "./pg-mfa-pending-store.ts";
export {
  InMemoryMfaPendingStore,
  MFA_PENDING_SECONDS,
  mfaGateFromService,
  type LoginMfa,
  type MfaPendingStore,
} from "./mfa-login.ts";

export { createGoogleIntegrationHttp } from "./google-http.ts";
export { createGoogleIntegrationContract } from "./google-integration.ts";
export { createGoogleSelectionService } from "./google-selection-service.ts";
export { createGoogleReportReader, validateGoogleReportCandidate } from "./google-report-read.ts";
