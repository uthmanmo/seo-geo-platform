import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { STRONG, createHarness, registerVerified, stopCluster, type Harness } from "./harness.ts";

let h: Harness;
beforeAll(async () => {
  h = await createHarness();
}, 120_000);
afterAll(async () => {
  await h.close();
  await stopCluster();
});

async function loggedIn(): Promise<{ token: string; userId: string; email: string }> {
  const email = await registerVerified(h);
  const r = await h.service.login({ email, password: STRONG });
  if (!r.ok) throw new Error("login failed");
  return { token: r.token, userId: r.userId, email };
}

describe("account export: identity part", () => {
  it("returns the signed-in user's own data after the password is confirmed", async () => {
    const a = await loggedIn();
    const result = await h.service.exportAccount(a.token, STRONG);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.userId).toBe(a.userId);
    expect(result.account.user.id).toBe(a.userId);
    expect(result.account.user.email).toBe(a.email);
    expect(result.account.sessions).toHaveLength(1);
    expect(result.account.sessions[0]?.current).toBe(true);
  });

  it("contains no password hash, token hash or hashed address", async () => {
    const a = await loggedIn();
    const result = await h.service.exportAccount(a.token, STRONG);
    if (!result.ok) throw new Error("export failed");
    const text = JSON.stringify(result);
    expect(text).not.toContain("$argon2");
    expect(text).not.toMatch(/token_?hash|ip_?hash|passwordHash/i);
    expect(text).not.toContain(STRONG);
    expect(text).not.toContain(a.token);
  });

  it("never includes another user's data, even from the same time", async () => {
    const a = await loggedIn();
    const b = await loggedIn();
    const result = await h.service.exportAccount(a.token, STRONG);
    if (!result.ok) throw new Error("export failed");
    const text = JSON.stringify(result);
    expect(text).not.toContain(b.userId);
    expect(text).not.toContain(b.email);
  });

  it("refuses a wrong password, junk tokens and a logged-out session", async () => {
    const a = await loggedIn();
    expect(await h.service.exportAccount(a.token, "not-the-password")).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(await h.service.exportAccount(a.token, "")).toEqual({ ok: false, error: "invalid" });
    expect(await h.service.exportAccount(a.token, 5)).toEqual({ ok: false, error: "invalid" });
    expect(await h.service.exportAccount("junk", STRONG)).toEqual({
      ok: false,
      error: "unauthenticated",
    });
    expect(await h.service.exportAccount(undefined, STRONG)).toEqual({
      ok: false,
      error: "unauthenticated",
    });
    await h.service.logout(a.token);
    expect(await h.service.exportAccount(a.token, STRONG)).toEqual({
      ok: false,
      error: "unauthenticated",
    });
  });

  it("throttles repeated wrong passwords, and the right one is refused while blocked", async () => {
    const a = await loggedIn();
    let blocked = false;
    for (let i = 0; i < 30 && !blocked; i += 1) {
      const r = await h.service.exportAccount(a.token, "wrong-password-" + String(i));
      blocked = !r.ok && r.error === "rate_limited";
    }
    expect(blocked).toBe(true);
    expect(await h.service.exportAccount(a.token, STRONG)).toMatchObject({
      ok: false,
      error: "rate_limited",
    });
  });
});
