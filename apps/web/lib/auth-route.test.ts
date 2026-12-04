import { describe, expect, it, vi } from "vitest";
import { createAuthPost } from "./auth-route";

function fakeHandlers() {
  const ok = () => Promise.resolve(new Response("ok", { status: 200 }));
  return {
    signup: vi.fn(ok),
    verifyEmail: vi.fn(ok),
    login: vi.fn(ok),
    logout: vi.fn(ok),
    logoutAll: vi.fn(ok),
    requestPasswordReset: vi.fn(ok),
    resetPassword: vi.fn(ok),
  };
}

describe("createAuthPost", () => {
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
