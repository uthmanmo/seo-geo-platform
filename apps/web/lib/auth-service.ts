import {
  AuthService,
  PgThrottleStore,
  LocalListBreachedChecker,
  PgAuthStore,
  PgMfaPendingStore,
  PgMfaStore,
  MfaService,
  mfaGateFromService,
  createArgon2Hasher,
  createAuthConfig,
  createAuthHandlers,
  createProviderMailer,
} from "@seo-geo/auth";
import { loadEnv, type Env } from "@seo-geo/core";
import { createKeyring } from "@seo-geo/core/crypto";
import { createEmailProvider } from "./email-provider";
import { getPool } from "./db-pool";

export interface AuthServer {
  handlers: ReturnType<typeof createAuthHandlers>;
  service: AuthService;
  /** Name of the session cookie, so server code can read it without re-deriving the config. */
  cookieName: string;
}

/**
 * Builds the auth service and its HTTP handlers from the environment. The email provider comes from
 * EMAIL_PROVIDER: the env schema refuses to boot in production unless it is smtp.
 * The throttle store is in Postgres (migration 0026): limits survive a restart and span instances.
 */
export function createAuthServer(env: Env): AuthServer {
  const secure = new URL(env.APP_URL).protocol === "https:";
  const config = createAuthConfig({
    cookie: secure ? { name: "__Host-session", secure: true } : { name: "session", secure: false },
  });
  const mfaService = new MfaService({
    store: new PgMfaStore(getPool()),
    keyring: createKeyring({
      current: env.ENCRYPTION_KEY_CURRENT,
      previous: env.ENCRYPTION_KEY_PREVIOUS,
    }),
    issuer: "Rasad",
  });
  const service = new AuthService({
    store: new PgAuthStore(getPool()),
    mailer: createProviderMailer(createEmailProvider(env), env.APP_URL),
    hasher: createArgon2Hasher(config.argon2),
    breached: new LocalListBreachedChecker(),
    config,
    throttleStore: new PgThrottleStore(getPool()),
    ipHashKey: env.AUTH_SECRET,
    // Second factor at login. A user without MFA enrolled logs in exactly as before; there is no
    // enrollment screen yet, so nobody is enrolled until the settings slice ships.
    mfa: mfaGateFromService(mfaService),
    mfaPending: new PgMfaPendingStore(getPool()),
  });
  const handlers = createAuthHandlers({
    service,
    config,
    appUrl: env.APP_URL,
    mfa: mfaService,
    // Behind a proxy the deployment must say which header carries the client address. In
    // development there is no proxy: take the first forwarded entry, else the shared bucket.
    getClientIp: (request) => request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
  });
  return { handlers, service, cookieName: config.cookie.name };
}

let server: AuthServer | undefined;

/** Process-wide instance, built lazily so a build or prerender never opens the database. */
export function getAuthServer(): AuthServer {
  server ??= createAuthServer(loadEnv());
  return server;
}
