export { createAuthConfig, defaultAuthConfig, type AuthConfig } from "./config.js";
export {
  AuthService,
  type AuthDeps,
  type BotChallenge,
  type LoginResult,
  type RequestInfo,
  type SessionInfo,
  type SignupResult,
  type SimpleResult,
} from "./service.js";
export {
  createAuthHandlers,
  readCookie,
  serializeSessionCookie,
  type AuthHandlerOptions,
} from "./http.js";
export { createProviderMailer, type AuthMailer, type MailTarget } from "./mailer.js";
export { PgAuthStore } from "./pg-store.js";
export type { AuthStore, EmailTokenPurpose, Locale, SessionRecord, UserRecord } from "./store.js";
export { InMemoryThrottleStore, Throttle, type ThrottleStore } from "./throttle.js";
export {
  LocalListBreachedChecker,
  checkPassword,
  createArgon2Hasher,
  type BreachedPasswordChecker,
  type PasswordHasher,
  type PasswordProblem,
} from "./password.js";
export {
  createOAuthRequest,
  stateMatches,
  type OAuthProfile,
  type OAuthProvider,
  type OAuthRequest,
} from "./oauth.js";
export { generateToken, hashToken, keyedHash, looksLikeToken } from "./tokens.js";
