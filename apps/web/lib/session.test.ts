import { describe, expect, it, vi } from "vitest";
import { resolveSession, sessionRedirect } from "./session";

describe("resolveSession", () => {
  it("returns null without calling the validator when the cookie is missing or empty", async () => {
    const validate = vi.fn();
    expect(await resolveSession(undefined, validate)).toBeNull();
    expect(await resolveSession("", validate)).toBeNull();
    expect(validate).not.toHaveBeenCalled();
  });
  it("returns null for a token the service rejects", async () => {
    expect(await resolveSession("bad", () => Promise.resolve(null))).toBeNull();
  });
  it("treats a validator failure as signed out", async () => {
    expect(await resolveSession("t", () => Promise.reject(new Error("db down")))).toBeNull();
  });
  it("ignores unrelated session metadata", async () => {
    const info = { userId: "u1", emailVerified: true, sessionId: "s1", locale: "ar" };
    expect(await resolveSession("t", () => Promise.resolve(info))).toEqual({
      userId: "u1",
      emailVerified: true,
    });
  });
  it("keeps positive TOTP proof from the server session validator", async () => {
    const info = { userId: "u1", emailVerified: true, totpVerified: true as const };
    expect(await resolveSession("t", () => Promise.resolve(info))).toEqual(info);
  });
});

describe("sessionRedirect", () => {
  it("sends signed-out users to login and unverified users to verify, with no return path", () => {
    expect(sessionRedirect("en", null)).toBe("/en/login");
    expect(sessionRedirect("ar", { userId: "u", emailVerified: false })).toBe("/ar/verify");
    expect(sessionRedirect("en", { userId: "u", emailVerified: true })).toBeNull();
  });
});
