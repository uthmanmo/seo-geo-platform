import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "../middleware";
import { buildCsp, makeNonce, securityHeaders } from "./security-headers";

const directive = (csp: string, name: string): string =>
  csp.split("; ").find((d) => d.startsWith(`${name} `)) ?? "";

describe("content security policy", () => {
  it("allows scripts only from the page itself and the nonce, never unsafe-inline", () => {
    const csp = buildCsp({ nonce: "abc", dev: false });
    const script = directive(csp, "script-src");
    expect(script).toBe("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(script).not.toContain("unsafe-inline");
    expect(script).not.toContain("unsafe-eval");
  });

  it("locks framing, plugins, base and form targets", () => {
    const csp = buildCsp({ nonce: "abc", dev: false });
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("upgrade-insecure-requests");
  });

  it("development adds eval for React tooling and does not force https", () => {
    const csp = buildCsp({ nonce: "abc", dev: true });
    expect(directive(csp, "script-src")).toContain("'unsafe-eval'");
    expect(csp).not.toContain("upgrade-insecure-requests");
  });

  it("makes a different 16-byte nonce each time, safe to put in a header", () => {
    const a = makeNonce();
    const b = makeNonce();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
  });
});

describe("other headers", () => {
  it("production sends HSTS, nosniff, referrer, permissions, opener and frame headers", () => {
    const h = securityHeaders({ nonce: "n", dev: false });
    expect(h["Strict-Transport-Security"]).toBe("max-age=63072000; includeSubDomains");
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["Permissions-Policy"]).toContain("camera=()");
    expect(h["Cross-Origin-Opener-Policy"]).toBe("same-origin");
    expect(h["X-Frame-Options"]).toBe("DENY");
  });

  it("development does not send HSTS", () => {
    expect(securityHeaders({ nonce: "n", dev: true })["Strict-Transport-Security"]).toBeUndefined();
  });
});

describe("middleware", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const NEEDED = [
    "Content-Security-Policy",
    "Strict-Transport-Security",
    "X-Content-Type-Options",
    "Referrer-Policy",
    "Permissions-Policy",
    "X-Frame-Options",
  ];

  it("sets every header on a normal page response, with a new nonce per request", () => {
    vi.stubEnv("NODE_ENV", "production");
    const first = middleware(new NextRequest("https://app.example.test/en/login"));
    const second = middleware(new NextRequest("https://app.example.test/en/login"));
    for (const name of NEEDED) expect(first.headers.get(name)).toBeTruthy();
    const nonce = (r: Response): string | undefined =>
      /'nonce-([^']+)'/.exec(r.headers.get("Content-Security-Policy") ?? "")?.[1];
    expect(nonce(first)).toBeTruthy();
    expect(nonce(first)).not.toBe(nonce(second));
  });

  it("also sets them on a locale redirect", () => {
    vi.stubEnv("NODE_ENV", "production");
    const response = middleware(new NextRequest("https://app.example.test/"));
    expect(response.status).toBeGreaterThanOrEqual(300);
    expect(response.status).toBeLessThan(400);
    for (const name of NEEDED) expect(response.headers.get(name)).toBeTruthy();
  });

  it("passes the nonce and policy to the page through the request, not from the client", () => {
    vi.stubEnv("NODE_ENV", "production");
    const forged = new NextRequest("https://app.example.test/en/login", {
      headers: { "content-security-policy": "script-src *", "x-nonce": "attacker" },
    });
    const response = middleware(forged);
    const csp = response.headers.get("Content-Security-Policy") ?? "";
    expect(csp).not.toContain("script-src *");
    expect(csp).not.toContain("attacker");
    expect(response.headers.get("x-middleware-request-x-nonce")).not.toBe("attacker");
    expect(response.headers.get("x-middleware-request-content-security-policy")).toBe(csp);
  });
});
