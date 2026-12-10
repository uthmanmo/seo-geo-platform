import type { AuthConfig } from "./config.ts";
import { MFA_PENDING_SECONDS } from "./mfa-login.ts";
import type { MfaService } from "./mfa.ts";
import type { AuthService, RequestInfo } from "./service.ts";

// Framework-neutral HTTP handlers (Web Request in, Response out). The Next.js route files that mount
// them are written in T0.11 together with the pages. Every handler is POST only, checks Origin
// (CSRF), requires application/json, and limits the body size.

export interface AuthHandlerOptions {
  service: AuthService;
  config: AuthConfig;
  /** Canonical app origin, from APP_URL. Requests from any other Origin are refused. */
  appUrl: string;
  /**
   * Returns the real client address. REQUIRED: only the deployment knows which proxy header to trust.
   * Returning undefined puts the request in a shared bucket, so wire this up before going live.
   */
  getClientIp: (request: Request) => string | undefined;
  maxBodyBytes?: number;
  /** Enrollment and management of the second factor. Left out, the mfa-* management handlers answer 404. */
  mfa?: MfaService;
}

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};

function json(
  status: number,
  body: unknown,
  extra: Record<string, string> | [string, string][] = {},
): Response {
  const headers = new Headers(JSON_HEADERS);
  for (const [k, v] of Array.isArray(extra) ? extra : Object.entries(extra)) headers.append(k, v);
  return new Response(JSON.stringify(body), { status, headers });
}

/** Cookie that carries the pending-MFA token between the password step and the code step. */
const PENDING_COOKIE = "mfa_pending";

export function serializePendingCookie(
  config: AuthConfig,
  token: string,
  maxAgeSeconds: number,
): string {
  const parts = [
    `${config.cookie.secure ? "__Host-" : ""}${PENDING_COOKIE}=${token}`,
    "Path=/",
    `Max-Age=${String(Math.max(0, Math.floor(maxAgeSeconds)))}`,
    "HttpOnly",
    "SameSite=Strict",
  ];
  if (config.cookie.secure) parts.push("Secure");
  return parts.join("; ");
}

export function serializeSessionCookie(
  config: AuthConfig,
  token: string,
  maxAgeSeconds: number,
): string {
  const parts = [
    `${config.cookie.name}=${token}`,
    "Path=/",
    `Max-Age=${String(Math.max(0, Math.floor(maxAgeSeconds)))}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (config.cookie.secure) parts.push("Secure");
  return parts.join("; ");
}

export function readCookie(header: string | null, name: string): string | undefined {
  if (header === null) return undefined;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return undefined;
}

export function createAuthHandlers(options: AuthHandlerOptions) {
  const { service, config } = options;
  const appOrigin = new URL(options.appUrl).origin;
  const maxBody = options.maxBodyBytes ?? 16 * 1024;

  function info(request: Request): RequestInfo {
    return {
      ip: options.getClientIp(request),
      userAgent: request.headers.get("user-agent") ?? undefined,
    };
  }

  /** Returns a Response when the request must be refused, otherwise the parsed JSON body. */
  async function guard(request: Request): Promise<Response | { body: unknown }> {
    if (request.method !== "POST")
      return json(405, { code: "method_not_allowed" }, { allow: "POST" });
    const origin = request.headers.get("origin");
    if (origin === null || origin !== appOrigin) return json(403, { code: "forbidden_origin" });
    const type = request.headers.get("content-type") ?? "";
    if (!/^application\/json\s*(;|$)/i.test(type))
      return json(415, { code: "unsupported_media_type" });
    const text = await request.text();
    if (new TextEncoder().encode(text).length > maxBody)
      return json(413, { code: "payload_too_large" });
    if (text === "") return { body: {} };
    try {
      return { body: JSON.parse(text) as unknown };
    } catch {
      return json(400, { code: "validation" });
    }
  }

  const rateLimited = (seconds: number): Response =>
    json(
      429,
      { code: "auth.rate_limited", retryAfterSec: seconds },
      { "retry-after": String(seconds) },
    );

  const field = (body: unknown, name: string): unknown =>
    typeof body === "object" && body !== null ? (body as Record<string, unknown>)[name] : undefined;

  const notFound = (): Response => json(404, { code: "not_found" });
  const mfaFail = (reason: string): Response =>
    reason === "locked"
      ? json(429, { code: "auth.mfa_locked" })
      : reason === "invalid"
        ? json(400, { code: "auth.mfa_invalid" })
        : json(409, { code: `auth.mfa_${reason}` });

  /** Signed-in guard for the MFA management handlers. */
  async function signedIn(
    request: Request,
  ): Promise<Response | { body: unknown; userId: string; mfa: MfaService }> {
    const g = await guard(request);
    if (g instanceof Response) return g;
    if (options.mfa === undefined) return notFound();
    const session = await service.validateSession(
      readCookie(request.headers.get("cookie"), config.cookie.name),
    );
    if (session === null) return json(401, { code: "auth.unauthenticated" });
    return { body: g.body, userId: session.userId, mfa: options.mfa };
  }

  return {
    async signup(request: Request): Promise<Response> {
      const g = await guard(request);
      if (g instanceof Response) return g;
      const botToken = field(g.body, "botToken");
      const result = await service.signup(
        g.body,
        info(request),
        typeof botToken === "string" ? botToken : undefined,
      );
      if (result.ok) return json(202, { code: "verification_sent" });
      if (result.error === "rate_limited") return rateLimited(result.retryAfterSeconds);
      return json(400, { code: "validation", field: result.field, problem: result.problem });
    },

    async verifyEmail(request: Request): Promise<Response> {
      const g = await guard(request);
      if (g instanceof Response) return g;
      const result = await service.verifyEmail(field(g.body, "token"));
      return result.ok ? json(200, { ok: true }) : json(400, { code: "auth.invalid_token" });
    },

    async login(request: Request): Promise<Response> {
      const g = await guard(request);
      if (g instanceof Response) return g;
      const result = await service.login(g.body, info(request));
      if (result.ok) {
        const maxAge = (result.expiresAt.getTime() - Date.now()) / 1000;
        return json(
          200,
          { next: result.emailVerified ? "app" : "verify" },
          { "set-cookie": serializeSessionCookie(config, result.token, maxAge) },
        );
      }
      if (result.error === "rate_limited") return rateLimited(result.retryAfterSeconds);
      if (result.error === "validation") return json(400, { code: "validation" });
      if (result.error === "mfa_required")
        return json(
          200,
          { next: "mfa" },
          {
            "set-cookie": serializePendingCookie(config, result.pendingToken, MFA_PENDING_SECONDS),
          },
        );
      return json(401, { code: "auth.invalid" });
    },

    /** Second step of login: the pending cookie plus a code from the authenticator or a recovery code. */
    async mfaVerify(request: Request): Promise<Response> {
      const g = await guard(request);
      if (g instanceof Response) return g;
      const pending = readCookie(
        request.headers.get("cookie"),
        `${config.cookie.secure ? "__Host-" : ""}${PENDING_COOKIE}`,
      );
      const result = await service.completeMfaLogin(pending, field(g.body, "code"), info(request));
      if (result.ok) {
        const maxAge = (result.expiresAt.getTime() - Date.now()) / 1000;
        return json(200, { next: result.emailVerified ? "app" : "verify" }, [
          ["set-cookie", serializeSessionCookie(config, result.token, maxAge)],
          ["set-cookie", serializePendingCookie(config, "", 0)],
        ]);
      }
      return json(401, { code: "auth.mfa_invalid" });
    },

    async mfaStatus(request: Request): Promise<Response> {
      const a = await signedIn(request);
      if (a instanceof Response) return a;
      return json(200, await a.mfa.status(a.userId));
    },

    /** Step 1 of enrollment: returns the secret and the otpauth URI once. Protects nothing until confirmed. */
    async mfaEnrollStart(request: Request): Promise<Response> {
      const a = await signedIn(request);
      if (a instanceof Response) return a;
      const label = (await service.accountEmail(a.userId)) ?? "account";
      const r = await a.mfa.beginEnrollment(a.userId, label);
      if (!r.ok) return mfaFail(r.reason);
      return json(200, { secret: r.secret, otpauthUri: r.otpauthUri });
    },

    /** Step 2: a code from the app turns MFA on and returns the recovery codes, shown once. */
    async mfaEnrollConfirm(request: Request): Promise<Response> {
      const a = await signedIn(request);
      if (a instanceof Response) return a;
      const r = await a.mfa.confirmEnrollment(a.userId, field(a.body, "code"));
      if (!r.ok) return mfaFail(r.reason);
      return json(200, { recoveryCodes: r.recoveryCodes });
    },

    async mfaDisable(request: Request): Promise<Response> {
      const a = await signedIn(request);
      if (a instanceof Response) return a;
      const r = await a.mfa.disable(a.userId, field(a.body, "code"));
      return r.ok ? json(200, { ok: true }) : mfaFail(r.reason);
    },

    async mfaRecoveryRegenerate(request: Request): Promise<Response> {
      const a = await signedIn(request);
      if (a instanceof Response) return a;
      const r = await a.mfa.regenerateRecoveryCodes(a.userId, field(a.body, "code"));
      return r.ok ? json(200, { recoveryCodes: r.recoveryCodes }) : mfaFail(r.reason);
    },

    async logout(request: Request): Promise<Response> {
      const g = await guard(request);
      if (g instanceof Response) return g;
      await service.logout(readCookie(request.headers.get("cookie"), config.cookie.name));
      return new Response(null, {
        status: 204,
        headers: {
          "cache-control": "no-store",
          "set-cookie": serializeSessionCookie(config, "", 0),
        },
      });
    },

    async logoutAll(request: Request): Promise<Response> {
      const g = await guard(request);
      if (g instanceof Response) return g;
      const result = await service.logoutAll(
        readCookie(request.headers.get("cookie"), config.cookie.name),
      );
      if (!result.ok) return json(401, { code: "auth.unauthenticated" });
      return json(
        200,
        { revoked: result.revoked },
        { "set-cookie": serializeSessionCookie(config, "", 0) },
      );
    },

    async requestPasswordReset(request: Request): Promise<Response> {
      const g = await guard(request);
      if (g instanceof Response) return g;
      const result = await service.requestPasswordReset(field(g.body, "email"), info(request));
      if (result.ok) return json(202, { code: "reset_sent" });
      if (result.error === "rate_limited") return rateLimited(result.retryAfterSeconds ?? 0);
      return json(400, { code: "validation" });
    },

    async resendVerification(request: Request): Promise<Response> {
      const g = await guard(request);
      if (g instanceof Response) return g;
      const result = await service.resendVerification(field(g.body, "email"), info(request));
      if (result.ok) return json(202, { code: "verification_sent" });
      if (result.error === "rate_limited") return rateLimited(result.retryAfterSeconds ?? 0);
      return json(400, { code: "validation" });
    },

    async resetPassword(request: Request): Promise<Response> {
      const g = await guard(request);
      if (g instanceof Response) return g;
      const result = await service.resetPassword(field(g.body, "token"), field(g.body, "password"));
      if (result.ok)
        return json(200, { ok: true }, { "set-cookie": serializeSessionCookie(config, "", 0) });
      if (result.error === "validation")
        return json(400, { code: "validation", field: "password", problem: result.problem });
      return json(400, { code: "auth.invalid_token" });
    },
  };
}
