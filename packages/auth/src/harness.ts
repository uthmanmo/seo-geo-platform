import { createHash, randomBytes, randomUUID } from "node:crypto";
import pg from "pg";
import {
  createMigratedDatabase,
  startTestCluster,
  type TestCluster,
  type TestDatabase,
} from "@seo-geo/db/test-db";
import { createAuthConfig, type AuthConfig } from "./config.ts";
import { createKeyring } from "@seo-geo/core/crypto";
import { createAuthHandlers } from "./http.ts";
import { MfaService } from "./mfa.ts";
import { PgMfaPendingStore } from "./pg-mfa-pending-store.ts";
import { PgMfaStore } from "./pg-mfa-store.ts";
import type { AuthMailer, MailTarget } from "./mailer.ts";
import { LocalListBreachedChecker, createArgon2Hasher, type PasswordHasher } from "./password.ts";
import { PgAuthStore } from "./pg-store.ts";
import { AuthService, type BotChallenge } from "./service.ts";
import { PgThrottleStore } from "./pg-throttle.ts";

export interface SentMail {
  kind: "verify" | "signup-existing" | "reset" | "lockout" | "password-changed";
  to: string;
  token?: string;
}

export interface Harness {
  service: AuthService;
  handlers: ReturnType<typeof createAuthHandlers>;
  /** Set when createHarness was called with { mfaService: true }. */
  mfaService?: MfaService | undefined;
  mails: SentMail[];
  admin: pg.Pool;
  appPool: pg.Pool;
  config: AuthConfig;
  setNow(d: Date): void;
  now(): Date;
  hashCalls: { hash: number; verify: number };
  failMail: { on: boolean };
  bot: { ok: boolean };
  close(): Promise<void>;
}

let cluster: TestCluster | undefined;
export async function getCluster(): Promise<TestCluster> {
  cluster ??= await startTestCluster();
  return cluster;
}
export async function stopCluster(): Promise<void> {
  await cluster?.stop();
  cluster = undefined;
}

export const APP_URL = "https://app.example.test";

export async function createHarness(
  overrides: Partial<AuthConfig> = {},
  extra: {
    mfa?: import("./mfa-login.ts").LoginMfa;
    /** True: build an MfaService on the harness pool and wire the management handlers. */
    mfaService?: boolean;
    pgMfaPending?: boolean;
  } = {},
): Promise<Harness> {
  const db: TestDatabase = await createMigratedDatabase(await getCluster());
  const appPool = new pg.Pool({ ...db.user, max: 8 });
  const admin = new pg.Pool({ ...db.admin, max: 2 });
  const config = createAuthConfig(overrides);
  const mails: SentMail[] = [];
  const failMail = { on: false };
  const bot = { ok: true };
  const hashCalls = { hash: 0, verify: 0 };
  const real = createArgon2Hasher({ memoryCostKiB: 1024, timeCost: 1, parallelism: 1 });
  const hasher: PasswordHasher = {
    hash: (p) => {
      hashCalls.hash += 1;
      return real.hash(p);
    },
    verify: (h, p) => {
      hashCalls.verify += 1;
      return real.verify(h, p);
    },
    needsRehash: (h) => real.needsRehash(h),
  };
  const push = (kind: SentMail["kind"], to: MailTarget, token?: string): Promise<void> => {
    if (failMail.on) return Promise.reject(new Error("mail provider down"));
    mails.push({ kind, to: to.email, ...(token === undefined ? {} : { token }) });
    return Promise.resolve();
  };
  const mailer: AuthMailer = {
    sendVerify: (to, token) => push("verify", to, token),
    sendSignupExisting: (to) => push("signup-existing", to),
    sendReset: (to, token) => push("reset", to, token),
    sendLockout: (to) => push("lockout", to),
    sendPasswordChanged: (to) => push("password-changed", to),
  };
  let clock = new Date();
  const botChallenge: BotChallenge = { verify: () => Promise.resolve(bot.ok) };
  const service = new AuthService({
    store: new PgAuthStore(appPool),
    mailer,
    hasher,
    breached: new LocalListBreachedChecker(),
    config,
    throttleStore: new PgThrottleStore(appPool),
    ipHashKey: "test-only-ip-hash-key",
    now: () => clock,
    bot: botChallenge,
    ...(extra.mfa === undefined ? {} : { mfa: extra.mfa }),
    ...(extra.pgMfaPending === true ? { mfaPending: new PgMfaPendingStore(appPool) } : {}),
  });
  const mfaService =
    extra.mfaService === true
      ? new MfaService({
          store: new PgMfaStore(appPool),
          keyring: createKeyring({ current: randomBytes(32).toString("base64") }),
          issuer: "Rasad Test",
          now: () => clock,
        })
      : undefined;
  const handlers = createAuthHandlers({
    service,
    config,
    appUrl: APP_URL,
    getClientIp: (r) => r.headers.get("x-test-ip") ?? undefined,
    ...(mfaService === undefined ? {} : { mfa: mfaService }),
  });
  return {
    service,
    handlers,
    ...(mfaService === undefined ? {} : { mfaService }),
    mails,
    admin,
    appPool,
    config,
    setNow: (d) => {
      clock = d;
    },
    now: () => clock,
    hashCalls,
    failMail,
    bot,
    close: async () => {
      await appPool.end();
      await admin.end();
      await db.drop();
    },
  };
}

export const sha256 = (s: string): string => createHash("sha256").update(s).digest("hex");
export const uniqueEmail = (prefix = "user"): string =>
  `${prefix}-${randomUUID().slice(0, 8)}@example.test`;
export const STRONG = "tangerine-orbit-77-lamp";

export function signupInput(
  email: string,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    name: "Test User",
    email,
    password: STRONG,
    acceptTerms: true,
    locale: "en",
    ...overrides,
  };
}

export function lastToken(h: Harness, kind: SentMail["kind"], to: string): string {
  const mail = [...h.mails].reverse().find((m) => m.kind === kind && m.to === to.toLowerCase());
  if (mail?.token === undefined) throw new Error(`no ${kind} mail for ${to}`);
  return mail.token;
}

export async function registerVerified(
  h: Harness,
  email = uniqueEmail(),
  password = STRONG,
): Promise<string> {
  await h.service.signup(signupInput(email, { password }), { ip: "198.51.100.1" });
  await h.service.verifyEmail(lastToken(h, "verify", email));
  return email;
}
