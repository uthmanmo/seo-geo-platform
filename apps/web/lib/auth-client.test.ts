import { describe, expect, it, vi } from "vitest";
import { postAuth } from "./auth-client";

function respond(status: number, body: unknown): typeof fetch {
  return vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status })));
}

describe("postAuth", () => {
  it("posts JSON same-origin and maps the reply", async () => {
    const f = respond(401, { code: "auth.invalid" });
    expect(await postAuth("login", { email: "a@b.co" }, f)).toEqual({
      status: 401,
      code: "auth.invalid",
    });
    const call = vi.mocked(f).mock.calls[0];
    expect(call?.[0]).toBe("/api/auth/login");
    expect(call?.[1]).toMatchObject({ method: "POST", credentials: "same-origin" });
  });
  it("keeps next and retryAfterSec", async () => {
    expect(await postAuth("login", {}, respond(200, { next: "verify" }))).toEqual({
      status: 200,
      next: "verify",
    });
    expect(
      await postAuth("signup", {}, respond(429, { code: "auth.rate_limited", retryAfterSec: 30 })),
    ).toEqual({
      status: 429,
      code: "auth.rate_limited",
      retryAfterSec: 30,
    });
  });
  it("survives an empty body and a network failure", async () => {
    const empty: typeof fetch = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));
    expect(await postAuth("login", {}, empty)).toEqual({ status: 204 });
    const down: typeof fetch = vi.fn(() => Promise.reject(new Error("offline")));
    expect(await postAuth("login", {}, down)).toEqual({ status: 0, code: "network" });
  });
  it("maps the MFA reply fields", async () => {
    const doFetch = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            secret: "ABC",
            otpauthUri: "otpauth://totp/x",
            recoveryCodes: ["a", "b", 3],
            enabled: true,
            recoveryCodesLeft: 7,
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      ),
    );
    const r = await postAuth("mfa-enroll-start", {}, doFetch);
    expect(r).toMatchObject({
      status: 200,
      secret: "ABC",
      otpauthUri: "otpauth://totp/x",
      recoveryCodes: ["a", "b"],
      enabled: true,
      recoveryCodesLeft: 7,
    });
    await expect(
      postAuth("mfa-verify", {}, doFetch as unknown as typeof fetch),
    ).resolves.toMatchObject({
      status: 200,
    });
  });

  it("refuses an action outside the allow-list", async () => {
    const f = respond(200, {});
    expect(await postAuth("../admin", {}, f)).toEqual({ status: 0, code: "unknown_action" });
    expect(f).not.toHaveBeenCalled();
  });
});
