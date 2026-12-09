import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createHarness,
  lastToken,
  registerVerified,
  signupInput,
  stopCluster,
  uniqueEmail,
  type Harness,
} from "./harness.ts";

let h: Harness;
beforeAll(async () => {
  h = await createHarness();
}, 120_000);
afterAll(async () => {
  await h.close();
  await stopCluster();
});

const count = (email: string): number =>
  h.mails.filter((m) => m.kind === "verify" && m.to === email).length;

describe("resend verification", () => {
  it("sends a new working link to an unverified account", async () => {
    const email = uniqueEmail("resend");
    await h.service.signup(signupInput(email), { ip: "198.51.100.70" });
    const first = lastToken(h, "verify", email);
    expect(await h.service.resendVerification(email, { ip: "198.51.100.71" })).toEqual({
      ok: true,
    });
    expect(count(email)).toBe(2);
    const second = lastToken(h, "verify", email);
    expect(second).not.toBe(first);
    expect(await h.service.verifyEmail(second)).toEqual({ ok: true });
    // The link is single use.
    expect(await h.service.verifyEmail(second)).toEqual({ ok: false, error: "invalid" });
  });

  it("answers the same for unknown, verified and malformed input and mails only the pending account", async () => {
    const verified = await registerVerified(h);
    const before = count(verified);
    const ghost = uniqueEmail("ghost-resend");
    expect(await h.service.resendVerification(ghost, { ip: "198.51.100.72" })).toEqual({
      ok: true,
    });
    expect(await h.service.resendVerification(verified, { ip: "198.51.100.73" })).toEqual({
      ok: true,
    });
    expect(h.mails.some((m) => m.to === ghost)).toBe(false);
    expect(count(verified)).toBe(before);
    for (const bad of ["nope", "", null, 5, { email: "x" }]) {
      expect(await h.service.resendVerification(bad, { ip: "198.51.100.74" })).toMatchObject({
        ok: false,
        error: "validation",
      });
    }
  });

  it("limits repeated requests for one address and for one source, even for unknown addresses", async () => {
    const email = uniqueEmail("flood");
    await h.service.signup(signupInput(email), { ip: "198.51.100.75" });
    const start = count(email);
    let limited = false;
    for (let i = 0; i < 20; i += 1) {
      const r = await h.service.resendVerification(email, { ip: `203.0.113.${String(i + 1)}` });
      if (!r.ok && r.error === "rate_limited") {
        limited = true;
        expect(r.retryAfterSeconds).toBeGreaterThan(0);
        break;
      }
    }
    expect(limited).toBe(true);
    expect(count(email) - start).toBeLessThanOrEqual(h.config.throttle.maxFailures);
    const ghost = uniqueEmail("flood-ghost");
    let ipLimited = false;
    for (let i = 0; i < 40; i += 1) {
      const r = await h.service.resendVerification(`${String(i)}${ghost}`, { ip: "203.0.113.200" });
      if (!r.ok && r.error === "rate_limited") ipLimited = true;
    }
    expect(ipLimited).toBe(true);
  });

  it("does not mail a disabled account", async () => {
    const email = uniqueEmail("disabled");
    await h.service.signup(signupInput(email), { ip: "198.51.100.76" });
    await h.admin.query("update users set is_disabled = true where email = $1", [email]);
    const before = count(email);
    expect(await h.service.resendVerification(email, { ip: "198.51.100.77" })).toEqual({
      ok: true,
    });
    expect(count(email)).toBe(before);
  });

  it("answers the same when the mail provider fails", async () => {
    const email = uniqueEmail("mailfail");
    await h.service.signup(signupInput(email), { ip: "198.51.100.78" });
    h.failMail.on = true;
    try {
      expect(await h.service.resendVerification(email, { ip: "198.51.100.79" })).toEqual({
        ok: true,
      });
    } finally {
      h.failMail.on = false;
    }
  });

  it("is mounted as POST /api/auth/resend-verification and checks the origin like the other handlers", async () => {
    const email = uniqueEmail("http");
    await h.service.signup(signupInput(email), { ip: "198.51.100.80" });
    const bad = await h.handlers.resendVerification(
      new Request("https://app.example.test/api/auth/resend-verification", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "https://evil.example" },
        body: JSON.stringify({ email }),
      }),
    );
    expect(bad.status).toBeGreaterThanOrEqual(400);
    const ok = await h.handlers.resendVerification(
      new Request("https://app.example.test/api/auth/resend-verification", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "https://app.example.test" },
        body: JSON.stringify({ email }),
      }),
    );
    expect(ok.status).toBe(202);
  });
});
