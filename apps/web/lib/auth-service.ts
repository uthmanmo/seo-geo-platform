import pg from "pg";
import {
  AuthService,
  InMemoryThrottleStore,
  LocalListBreachedChecker,
  PgAuthStore,
  createArgon2Hasher,
  createAuthConfig,
  createAuthHandlers,
  createProviderMailer,
} from "@seo-geo/auth";
import { loadEnv, type Env } from "@seo-geo/core";
import { FileEmailProvider } from "@seo-geo/providers";

export interface AuthServer {
  handlers: ReturnType<typeof createAuthHandlers>;
  service: AuthService;
  /** Name of the session cookie, so server code can read it without re-deriving the config. */
  cookieName: string;
}

/**
 * Builds the auth service and its HTTP handlers from the environment. The email provider is the
 * file adapter: the env schema already refuses to boot in production while that is the only one.
 * The throttle store is in memory, so limits reset on restart and do not span instances (T0.12).
 */
export function createAuthServer(env: Env): AuthServer {
  const secure = new URL(env.APP_URL).protocol === "https:";
  const config = createAuthConfig({
    cookie: secure ? { name: "__Host-session", secure: true } : { name: "session", secure: false },
  });
  const pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 4 });
  const service = new AuthService({
    store: new PgAuthStore(pool),
    mailer: createProviderMailer(
      new FileEmailProvider({ dir: "tmp/mail", from: env.EMAIL_FROM }),
      env.APP_URL,
    ),
    hasher: createArgon2Hasher(config.argon2),
    breached: new LocalListBreachedChecker(),
    config,
    throttleStore: new InMemoryThrottleStore(),
    ipHashKey: env.AUTH_SECRET,
  });
  const handlers = createAuthHandlers({
    service,
    config,
    appUrl: env.APP_URL,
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
