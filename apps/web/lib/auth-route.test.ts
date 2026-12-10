import { describe, expect, it, vi } from "vitest";
import { createAuthPost } from "./auth-route";

function fakeHandlers() {
  const ok = () => Promise.resolve(new Response("ok", { status: 200 }));
  return {
    signup: vi.fn(ok),
    verifyEmail: vi.fn(ok),
    login: vi.fn(ok),
    mfaVerify: vi.fn(ok),
    mfaStatus: vi.fn(ok),
    mfaEnrollStart: vi.fn(ok),
    mfaEnrollConfirm: vi.fn(ok),
    mfaDisable: vi.fn(ok),
    mfaRecoveryRegenerate: vi.fn(ok),
    logout: vi.fn(ok),
    logoutAll: vi.fn(ok),
    requestPasswordReset: vi.fn(ok),
    resetPassword: vi.fn(ok),
    resendVerification: vi.fn(ok),
  };
}

describe("createAuthPost", () => {
  it("routes mfa-verify to its handler", async () => {
    const h = fakeHandlers();
    const res = await createAuthPost(h)(
      "mfa-verify",
      new Request("https://x.test", { method: "POST" }),
    );
    expect(res.status).toBe(200);
    expect(h.mfaVerify).toHaveBeenCalledTimes(1);
  });

  it("routes resend-verification to its handler", async () => {
    const h = fakeHandlers();
    const post = createAuthPost(h);
    await post(
      "resend-verification",
      new Request("https://app.example.test/x", { method: "POST" }),
    );
    expect(h.resendVerification).toHaveBeenCalledTimes(1);
    expect(h.requestPasswordReset).not.toHaveBeenCalled();
  });

  it("routes each action to its handler", async () => {
    const h = fakeHandlers();
    const post = createAuthPost(h);
    const req = new Request("https://app.example.test/api/auth/login", { method: "POST" });
    await post("login", req);
    await post("logout-all", req);
    await post("verify-email", req);
    expect(h.login).toHaveBeenCalledTimes(1);
    expect(h.logoutAll).toHaveBeenCalledTimes(1);
    expect(h.verifyEmail).toHaveBeenCalledTimes(1);
    expect(h.signup).not.toHaveBeenCalled();
  });
  it("returns 404 for unknown or inherited names and calls nothing", async () => {
    const h = fakeHandlers();
    const post = createAuthPost(h);
    const req = new Request("https://app.example.test/api/auth/x", { method: "POST" });
    for (const name of ["nope", "constructor", "__proto__", "toString", ""]) {
      expect((await post(name, req)).status).toBe(404);
    }
    for (const fn of Object.values(h)) expect(fn).not.toHaveBeenCalled();
  });
});

describe("createAuthPost sign-up gate", () => {
  const req = new Request("https://app.example.test/api/auth/signup", { method: "POST" });
  it("answers 503 and does not call the handler while sign-up is closed", async () => {
    const h = fakeHandlers();
    const post = createAuthPost(h, { signupOpen: () => false });
    const res = await post("signup", req);
    expect(res.status).toBe(503);
    expect(((await res.json()) as { code: string }).code).toBe("auth.signup_paused");
    expect(h.signup).not.toHaveBeenCalled();
  });
  it("closing sign-up does not touch login or other actions", async () => {
    const h = fakeHandlers();
    const post = createAuthPost(h, { signupOpen: () => false });
    await post("login", req);
    expect(h.login).toHaveBeenCalledTimes(1);
  });
  it("calls the handler when sign-up is open or no gate is given", async () => {
    const h = fakeHandlers();
    await createAuthPost(h, { signupOpen: () => true })("signup", req);
    await createAuthPost(h)("signup", req);
    expect(h.signup).toHaveBeenCalledTimes(2);
  });
});
