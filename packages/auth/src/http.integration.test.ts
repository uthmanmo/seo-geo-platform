import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  APP_URL,
  STRONG,
  createHarness,
  registerVerified,
  signupInput,
  stopCluster,
  uniqueEmail,
  type Harness,
} from "./harness.js";
import { readCookie } from "./http.js";

let h: Harness;
beforeAll(async () => {
  h = await createHarness();
}, 120_000);
afterAll(async () => {
  await h.close();
  await stopCluster();
});

function post(
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
  raw?: string,
): Request {
  return new Request(`${APP_URL}/api/auth/${path}`, {
    method: "POST",
    headers: {
      origin: APP_URL,
      "content-type": "application/json",
      "x-test-ip": "203.0.113.200",
      ...headers,
    },
    body: raw ?? JSON.stringify(body),
  });
}

describe("http handlers", () => {
  it("signup returns 202 verification_sent, the same for a new and an existing address", async () => {
    const email = uniqueEmail("h");
    const a = await h.handlers.signup(post("signup", signupInput(email)));
    const b = await h.handlers.signup(post("signup", signupInput(email)));
    expect(a.status).toBe(202);
    expect(await a.json()).toEqual({ code: "verification_sent" });
    expect(b.status).toBe(202);
    expect(await b.json()).toEqual({ code: "verification_sent" });
  });

  it("login sets a __Host- cookie that is HttpOnly, Secure, SameSite=Lax, Path=/ and has no Domain", async () => {
    const email = await registerVerified(h);
    const res = await h.handlers.login(post("login", { email, password: STRONG }));
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ next: "app" });
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/^__Host-session=[A-Za-z0-9_-]{43};/);
    for (const flag of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/"])
      expect(cookie).toContain(flag);
    expect(cookie).not.toMatch(/Domain=/i);
    expect(res.headers.get("cache-control")).toContain("no-store");
    // The body never carries the token.
    expect(text).not.toContain(readCookie(cookie, "__Host-session") ?? "zzz");
  });

  it("wrong password is 401 auth.invalid with no cookie; lockout is 429 with Retry-After", async () => {
    const email = await registerVerified(h);
    const first = await h.handlers.login(
      post("login", { email, password: "wrong-password-1" }, { "x-test-ip": "192.0.2.61" }),
    );
    expect(first.status).toBe(401);
    expect(await first.json()).toEqual({ code: "auth.invalid" });
    expect(first.headers.get("set-cookie")).toBeNull();
    let last = first;
    for (let i = 0; i < h.config.throttle.maxFailures; i += 1) {
      last = await h.handlers.login(
        post(
          "login",
          { email, password: `wrong-password-${String(i)}` },
          { "x-test-ip": `192.0.2.${String(62 + i)}` },
        ),
      );
    }
    expect(last.status).toBe(429);
    expect(Number(last.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(last.headers.get("set-cookie")).toBeNull();
  });

  it("logout clears the cookie and kills the session", async () => {
    const email = await registerVerified(h);
    const login = await h.handlers.login(post("login", { email, password: STRONG }));
    const token = readCookie(login.headers.get("set-cookie"), "__Host-session") ?? "";
    expect(await h.service.validateSession(token)).not.toBeNull();
    const out = await h.handlers.logout(post("logout", {}, { cookie: `__Host-session=${token}` }));
    expect(out.status).toBe(204);
    expect(out.headers.get("set-cookie")).toMatch(/Max-Age=0/);
    expect(await h.service.validateSession(token)).toBeNull();
  });

  it("CSRF: a missing, foreign or look-alike Origin is refused before any work happens", async () => {
    const email = await registerVerified(h);
    const body = { email, password: STRONG };
    const withOrigin = (o: string | null): Request => {
      const headers: Record<string, string> = { "content-type": "application/json" };
      if (o !== null) headers.origin = o;
      return new Request(`${APP_URL}/api/auth/login`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
    };
    for (const o of [
      null,
      "https://evil.example",
      "https://app.example.test.evil.example",
      "http://app.example.test",
      "null",
    ]) {
      const res = await h.handlers.login(withOrigin(o));
      expect(res.status, String(o)).toBe(403);
      expect(res.headers.get("set-cookie")).toBeNull();
    }
  });

  it("refuses GET, a non-JSON content type, a malformed body and an oversized body", async () => {
    const get = await h.handlers.login(
      new Request(`${APP_URL}/api/auth/login`, { method: "GET", headers: { origin: APP_URL } }),
    );
    expect(get.status).toBe(405);
    const form = await h.handlers.login(
      post(
        "login",
        {},
        { "content-type": "application/x-www-form-urlencoded" },
        "email=a&password=b",
      ),
    );
    expect([400, 415]).toContain(form.status);
    const bad = await h.handlers.login(post("login", {}, {}, "{not json"));
    expect(bad.status).toBe(400);
    const big = await h.handlers.login(
      post("login", {}, {}, JSON.stringify({ email: "a@b.co", password: "x".repeat(20_000) })),
    );
    expect(big.status).toBe(413);
  });

  it("a session cookie sent with login is ignored (fixation) and replaced", async () => {
    const email = await registerVerified(h);
    const planted = "p".repeat(43);
    const res = await h.handlers.login(
      post("login", { email, password: STRONG }, { cookie: `__Host-session=${planted}` }),
    );
    expect(readCookie(res.headers.get("set-cookie"), "__Host-session")).not.toBe(planted);
    expect(await h.service.validateSession(planted)).toBeNull();
  });

  it("verify-email and reset-password handlers return 400 auth.invalid_token for a bad token", async () => {
    const v = await h.handlers.verifyEmail(post("verify-email", { token: "x".repeat(43) }));
    expect(v.status).toBe(400);
    expect(await v.json()).toEqual({ code: "auth.invalid_token" });
    const r = await h.handlers.resetPassword(
      post("reset-password", { token: "x".repeat(43), password: "kumquat-lantern-58-delta" }), // secret-scan:allow fake test fixture
    );
    expect(r.status).toBe(400);
  });
});
