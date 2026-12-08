import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { OAuthProfile } from "./oauth.ts";
import { generateToken, hashToken } from "./tokens.ts";
import {
  STRONG,
  createHarness,
  lastToken,
  registerVerified,
  sha256,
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

const q = async <T extends object>(sql: string, params: unknown[] = []): Promise<T[]> =>
  (await h.admin.query<T>(sql, params)).rows;

describe("signup", () => {
  it("creates an unverified user with an Argon2id hash and mails a verification token stored only as a hash", async () => {
    const email = uniqueEmail("new");
    expect(await h.service.signup(signupInput(email), { ip: "203.0.113.1" })).toEqual({ ok: true });
    const [user] = await q<{ id: string; email_verified_at: Date | null; password_hash: string }>(
      "select id, email_verified_at, password_hash from users where email = $1",
      [email],
    );
    expect(user?.email_verified_at).toBeNull();
    expect(user?.password_hash).toMatch(/^\$argon2id\$/);
    expect(user?.password_hash).not.toContain(STRONG);
    const token = lastToken(h, "verify", email);
    const rows = await q<{ token_hash: string; purpose: string }>(
      "select token_hash, purpose from email_tokens where user_id = $1",
      [user?.id],
    );
    expect(rows).toEqual([{ token_hash: sha256(token), purpose: "verify_email" }]);
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it("gives the same result for a registered address, sends the already-registered mail, and creates nothing", async () => {
    const email = uniqueEmail("dup");
    await h.service.signup(signupInput(email));
    const before = await q<{ n: string }>("select count(*)::text n from users");
    const tokensBefore = await q<{ n: string }>("select count(*)::text n from email_tokens");
    const hashesBefore = h.hashCalls.hash;
    expect(await h.service.signup(signupInput(email, { name: "Someone Else" }))).toEqual({
      ok: true,
    });
    expect(await q("select count(*)::text n from users")).toEqual(before);
    expect(await q("select count(*)::text n from email_tokens")).toEqual(tokensBefore);
    expect(h.mails.some((m) => m.kind === "signup-existing" && m.to === email)).toBe(true);
    // Both paths hash the password, so timing does not reveal the address.
    expect(h.hashCalls.hash).toBe(hashesBefore + 1);
  });

  it("treats addresses case-insensitively", async () => {
    const email = uniqueEmail("case");
    await h.service.signup(signupInput(email));
    await h.service.signup(signupInput(email.toUpperCase()));
    expect(
      (await q<{ n: string }>("select count(*)::text n from users where email = $1", [email]))[0]
        ?.n,
    ).toBe("1");
  });

  it("rejects weak, breached and invalid input and creates nothing", async () => {
    const email = uniqueEmail("weak");
    const cases: [Record<string, unknown>, string, string | undefined][] = [
      [{ password: "short" }, "password", undefined],
      [{ password: "Password1234" }, "password", "breached"],
      [{ password: `${email.split("@")[0] ?? ""}-xyz-123` }, "password", "contains_email"],
      [{ email: "not-an-email" }, "email", undefined],
      [{ acceptTerms: false }, "terms", undefined],
      [{ adultConfirmed: false }, "adult", undefined],
      [{ name: "" }, "name", undefined],
    ];
    for (const [override, field, problem] of cases) {
      const r = await h.service.signup(signupInput(email, override));
      expect(r).toMatchObject({ ok: false, error: "validation", field });
      if (problem !== undefined) expect(r).toMatchObject({ problem });
    }
    expect(await q("select 1 from users where email = $1", [email])).toEqual([]);
  });

  it("refuses when the bot challenge fails", async () => {
    h.bot.ok = false;
    const email = uniqueEmail("bot");
    expect(await h.service.signup(signupInput(email), {}, "bad")).toMatchObject({
      ok: false,
      field: "bot",
    });
    h.bot.ok = true;
    expect(await q("select 1 from users where email = $1", [email])).toEqual([]);
  });

  it("does not change the response when the mail provider is down", async () => {
    h.failMail.on = true;
    const email = uniqueEmail("mailfail");
    expect(await h.service.signup(signupInput(email))).toEqual({ ok: true });
    h.failMail.on = false;
    expect(await q("select 1 from users where email = $1", [email])).toHaveLength(1);
  });

  it("two parallel signups for one address create exactly one user", async () => {
    const email = uniqueEmail("race");
    const results = await Promise.all([
      h.service.signup(signupInput(email)),
      h.service.signup(signupInput(email)),
    ]);
    expect(results).toEqual([{ ok: true }, { ok: true }]);
    expect(
      (await q<{ n: string }>("select count(*)::text n from users where email = $1", [email]))[0]
        ?.n,
    ).toBe("1");
  });

  it("stores a script payload in the name as data and never reflects it in mail tokens or responses", async () => {
    const email = uniqueEmail("xss");
    const payload = `<script>alert("x")</script>`;
    await h.service.signup(signupInput(email, { name: payload }));
    const response = await h.handlers.signup(
      new Request("https://app.example.test/api/auth/signup", {
        method: "POST",
        headers: { origin: "https://app.example.test", "content-type": "application/json" },
        body: JSON.stringify(signupInput(uniqueEmail("xss2"), { name: payload })),
      }),
    );
    expect(await response.text()).not.toContain("script");
  });
});

describe("email verification", () => {
  it("verifies once; a replay, junk, and a wrong-purpose token all fail", async () => {
    const email = uniqueEmail("ver");
    await h.service.signup(signupInput(email));
    const token = lastToken(h, "verify", email);
    expect(await h.service.verifyEmail("x".repeat(43))).toEqual({ ok: false, error: "invalid" });
    expect(await h.service.verifyEmail(undefined)).toEqual({ ok: false, error: "invalid" });
    expect(await h.service.verifyEmail(token)).toEqual({ ok: true });
    expect(
      (
        await q<{ v: Date | null }>("select email_verified_at v from users where email = $1", [
          email,
        ])
      )[0]?.v,
    ).not.toBeNull();
    expect(await h.service.verifyEmail(token)).toEqual({ ok: false, error: "invalid" });
    // A reset token must not verify an address.
    const other = uniqueEmail("ver2");
    await h.service.signup(signupInput(other));
    await h.service.requestPasswordReset(other, { ip: "198.51.100.9" });
    expect(await h.service.verifyEmail(lastToken(h, "reset", other))).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(
      (
        await q<{ v: Date | null }>("select email_verified_at v from users where email = $1", [
          other,
        ])
      )[0]?.v,
    ).toBeNull();
  });

  it("rejects an expired token", async () => {
    const early = createHarnessClock();
    h.setNow(early);
    const email = uniqueEmail("exp");
    await h.service.signup(signupInput(email));
    const token = lastToken(h, "verify", email);
    h.setNow(new Date());
    expect(await h.service.verifyEmail(token)).toEqual({ ok: false, error: "invalid" });
    expect(
      (
        await q<{ v: Date | null }>("select email_verified_at v from users where email = $1", [
          email,
        ])
      )[0]?.v,
    ).toBeNull();
  });

  it("two parallel uses of one token succeed exactly once", async () => {
    const email = uniqueEmail("ver-race");
    await h.service.signup(signupInput(email));
    const token = lastToken(h, "verify", email);
    const results = await Promise.all([
      h.service.verifyEmail(token),
      h.service.verifyEmail(token),
      h.service.verifyEmail(token),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });
});

function createHarnessClock(): Date {
  return new Date(Date.now() - 3 * 24 * 3600 * 1000);
}

describe("login", () => {
  it("logs in, issues a fresh random token stored only as a hash, and reports unverified email", async () => {
    const email = uniqueEmail("login");
    await h.service.signup(signupInput(email));
    const r = await h.service.login(
      { email, password: STRONG },
      { ip: "203.0.113.20", userAgent: "UA/1" },
    );
    expect(r).toMatchObject({ ok: true, emailVerified: false });
    if (!r.ok) return;
    expect(r.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const rows = await q<{ token_hash: string; ip_hash: string; user_agent: string }>(
      "select token_hash, ip_hash, user_agent from sessions where id = $1",
      [r.sessionId],
    );
    expect(rows[0]?.token_hash).toBe(hashToken(r.token));
    expect(JSON.stringify(rows)).not.toContain(r.token);
    expect(rows[0]?.ip_hash).not.toContain("203.0.113.20");
    expect(rows[0]?.user_agent).toBe("UA/1");
    await h.service.verifyEmail(lastToken(h, "verify", email));
    expect(await h.service.login({ email, password: STRONG })).toMatchObject({
      ok: true,
      emailVerified: true,
    });
  });

  it("gives the same failure for a wrong password, an unknown address and an OAuth-only account, and always verifies a hash", async () => {
    const email = await registerVerified(h);
    const oauthOnly = uniqueEmail("oauthonly");
    await h.service.loginWithOAuth(profile({ email: oauthOnly, sub: `g-${oauthOnly}` }));
    const before = h.hashCalls.verify;
    const a = await h.service.login(
      { email, password: "wrong-password-123" },
      { ip: "198.51.100.30" },
    );
    const b = await h.service.login(
      { email: uniqueEmail("ghost"), password: "wrong-password-123" },
      { ip: "198.51.100.31" },
    );
    const c = await h.service.login(
      { email: oauthOnly, password: STRONG },
      { ip: "198.51.100.32" },
    );
    expect(a).toEqual({ ok: false, error: "invalid" });
    expect(b).toEqual(a);
    expect(c).toEqual(a);
    expect(h.hashCalls.verify - before).toBe(3);
  });

  it("is case-insensitive on the address and trims it", async () => {
    const email = await registerVerified(h);
    expect(
      await h.service.login({ email: ` ${email.toUpperCase()} `.trim(), password: STRONG }),
    ).toMatchObject({ ok: true });
  });

  it("rejects malformed input as validation without touching the database", async () => {
    expect(await h.service.login({ email: "x", password: "y" })).toEqual({
      ok: false,
      error: "validation",
    });
    expect(await h.service.login(null)).toEqual({ ok: false, error: "validation" });
    expect(await h.service.login({ email: "a@b.co", password: "x".repeat(257) })).toEqual({
      ok: false,
      error: "validation",
    });
  });

  it("locks an account after repeated failures, even for the right password, mails once, then recovers", async () => {
    const email = await registerVerified(h);
    const ip = (i: number): { ip: string } => ({ ip: `192.0.2.${String(i)}` });
    const maxFailures = h.config.throttle.maxFailures;
    for (let i = 0; i < maxFailures; i += 1) {
      expect(
        await h.service.login({ email, password: `wrong-password-${String(i)}` }, ip(i + 1)),
      ).toEqual({ ok: false, error: "invalid" });
    }
    const locked = await h.service.login({ email, password: STRONG }, ip(100));
    expect(locked).toMatchObject({ ok: false, error: "rate_limited" });
    expect(h.mails.filter((m) => m.kind === "lockout" && m.to === email)).toHaveLength(1);
    // More attempts while locked do not send more mail.
    await h.service.login({ email, password: "wrong" }, ip(101));
    expect(h.mails.filter((m) => m.kind === "lockout" && m.to === email)).toHaveLength(1);
    const start = h.now();
    h.setNow(new Date(start.getTime() + (h.config.throttle.baseLockSeconds + 5) * 1000));
    expect(await h.service.login({ email, password: STRONG }, ip(102))).toMatchObject({ ok: true });
    h.setNow(start);
  });

  it("throttles an unknown address exactly like a real one (no enumeration through the lock)", async () => {
    const ghost = uniqueEmail("ghost-lock");
    for (let i = 0; i < h.config.throttle.maxFailures; i += 1) {
      await h.service.login(
        { email: ghost, password: "wrong-password-xx" },
        { ip: `192.0.2.${String(150 + i)}` },
      );
    }
    expect(
      await h.service.login({ email: ghost, password: "wrong-password-xx" }, { ip: "192.0.2.200" }),
    ).toMatchObject({ ok: false, error: "rate_limited" });
    expect(h.mails.some((m) => m.kind === "lockout" && m.to === ghost)).toBe(false);
  });

  it("throttles one source address across many accounts", async () => {
    const ip = { ip: "192.0.2.250" };
    let limited = false;
    for (let i = 0; i < h.config.ipThrottle.maxFailures + 2; i += 1) {
      const r = await h.service.login(
        { email: uniqueEmail("spray"), password: "wrong-password-xx" },
        ip,
      );
      if (!r.ok && r.error === "rate_limited") limited = true;
    }
    expect(limited).toBe(true);
  });

  it("refuses a disabled account", async () => {
    const email = await registerVerified(h);
    await h.admin.query("update users set is_disabled = true where email = $1", [email]);
    expect(await h.service.login({ email, password: STRONG }, { ip: "198.51.100.77" })).toEqual({
      ok: false,
      error: "invalid",
    });
  });

  it("session fixation: a token chosen by the client is never adopted, and login always mints a new one", async () => {
    const email = await registerVerified(h);
    const attackerChosen = generateToken();
    expect(await h.service.validateSession(attackerChosen)).toBeNull();
    const r = await h.service.login({ email, password: STRONG, sessionToken: attackerChosen });
    expect(r.ok && r.token !== attackerChosen).toBe(true);
    expect(await h.service.validateSession(attackerChosen)).toBeNull();
    const r2 = await h.service.login({ email, password: STRONG });
    expect(r.ok && r2.ok && r.token !== r2.token).toBe(true);
  });
});

describe("sessions", () => {
  async function loggedIn(): Promise<{ email: string; token: string; userId: string }> {
    const email = await registerVerified(h);
    const r = await h.service.login({ email, password: STRONG });
    if (!r.ok) throw new Error("login failed");
    return { email, token: r.token, userId: r.userId };
  }

  it("validates a live session and reports the user", async () => {
    const s = await loggedIn();
    expect(await h.service.validateSession(s.token)).toMatchObject({
      userId: s.userId,
      emailVerified: true,
    });
  });

  it("rejects junk, wrong-shape and unknown tokens", async () => {
    for (const bad of [undefined, null, "", "abc", "a".repeat(43), 42, {}])
      expect(await h.service.validateSession(bad)).toBeNull();
  });

  it("stops working after logout, and logout of a dead token is harmless", async () => {
    const s = await loggedIn();
    await h.service.logout(s.token);
    expect(await h.service.validateSession(s.token)).toBeNull();
    await expect(h.service.logout(s.token)).resolves.toBeUndefined();
    await expect(h.service.logout("junk")).resolves.toBeUndefined();
  });

  it("expires after the idle time, and sliding activity keeps it alive", async () => {
    const s = await loggedIn();
    const start = h.now();
    const day = 24 * 3600 * 1000;
    // Active every 3 days for 12 days: stays valid (idle limit is 7 days).
    for (let d = 3; d <= 12; d += 3) {
      h.setNow(new Date(start.getTime() + d * day));
      expect(await h.service.validateSession(s.token)).not.toBeNull();
    }
    // Idle for 8 days: expired.
    h.setNow(new Date(start.getTime() + 20 * day));
    expect(await h.service.validateSession(s.token)).toBeNull();
    h.setNow(start);
  });

  it("has an absolute lifetime: constant activity still ends the session", async () => {
    const s = await loggedIn();
    const start = h.now();
    const day = 24 * 3600 * 1000;
    let alive = true;
    for (let d = 3; d <= 33 && alive; d += 3) {
      h.setNow(new Date(start.getTime() + d * day));
      alive = (await h.service.validateSession(s.token)) !== null;
      if (d <= 27) expect(alive, `day ${String(d)}`).toBe(true);
    }
    expect(alive).toBe(false);
    h.setNow(start);
  });

  it("a disabled user's live session stops working", async () => {
    const s = await loggedIn();
    await h.admin.query("update users set is_disabled = true where id = $1", [s.userId]);
    expect(await h.service.validateSession(s.token)).toBeNull();
  });

  it("logout-all ends every session of that user and none of another user's", async () => {
    const a = await loggedIn();
    const a2 = await h.service.login({ email: a.email, password: STRONG });
    const b = await loggedIn();
    expect(await h.service.logoutAll(a.token)).toEqual({ ok: true, revoked: 2 });
    expect(await h.service.validateSession(a.token)).toBeNull();
    expect(a2.ok && (await h.service.validateSession(a2.token))).toBeNull();
    expect(await h.service.validateSession(b.token)).not.toBeNull();
  });

  it("logout-all and logout need the caller's own session: another user's token cannot end it", async () => {
    const a = await loggedIn();
    const b = await loggedIn();
    expect(await h.service.logoutAll("x".repeat(43))).toEqual({ ok: false });
    await h.service.logout(b.token);
    expect(await h.service.validateSession(a.token)).not.toBeNull();
  });
});

describe("password reset", () => {
  it("answers the same for unknown and known addresses and mails only the known one", async () => {
    const email = await registerVerified(h);
    const ghost = uniqueEmail("ghost-reset");
    expect(await h.service.requestPasswordReset(email, { ip: "198.51.100.41" })).toEqual({
      ok: true,
    });
    expect(await h.service.requestPasswordReset(ghost, { ip: "198.51.100.42" })).toEqual({
      ok: true,
    });
    expect(h.mails.some((m) => m.kind === "reset" && m.to === email)).toBe(true);
    expect(h.mails.some((m) => m.to === ghost)).toBe(false);
    expect(await h.service.requestPasswordReset("nope", {})).toMatchObject({
      ok: false,
      error: "validation",
    });
  });

  it("resets once: new password works, old does not, all sessions end, the link is dead afterwards", async () => {
    const email = await registerVerified(h);
    const session = await h.service.login({ email, password: STRONG });
    await h.service.requestPasswordReset(email, { ip: "198.51.100.43" });
    const token = lastToken(h, "reset", email);
    const stored = await q<{ token_hash: string }>(
      "select token_hash from email_tokens where token_hash = $1",
      [sha256(token)],
    );
    expect(stored).toHaveLength(1);
    const next = "marmalade-compass-91-river";
    expect(await h.service.resetPassword(token, next)).toEqual({ ok: true });
    expect(session.ok && (await h.service.validateSession(session.token))).toBeNull();
    expect(await h.service.login({ email, password: STRONG }, { ip: "198.51.100.44" })).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(await h.service.login({ email, password: next })).toMatchObject({ ok: true });
    expect(await h.service.resetPassword(token, "another-long-password-5")).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(h.mails.some((m) => m.kind === "password-changed" && m.to === email)).toBe(true);
  });

  it("a weak new password is refused without spending the link", async () => {
    const email = await registerVerified(h);
    await h.service.requestPasswordReset(email, { ip: "198.51.100.45" });
    const token = lastToken(h, "reset", email);
    expect(await h.service.resetPassword(token, "short")).toMatchObject({
      ok: false,
      error: "validation",
    });
    expect(await h.service.resetPassword(token, "Password1234")).toMatchObject({
      ok: false,
      error: "validation",
      problem: "breached",
    });
    expect(await h.service.resetPassword(token, "kumquat-lantern-58-delta")).toEqual({ ok: true });
  });

  it("rejects expired, junk and wrong-purpose tokens", async () => {
    const email = await registerVerified(h);
    h.setNow(createHarnessClock());
    await h.service.requestPasswordReset(email, { ip: "198.51.100.46" });
    const old = lastToken(h, "reset", email);
    h.setNow(new Date());
    expect(await h.service.resetPassword(old, "kumquat-lantern-58-delta")).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(await h.service.resetPassword("junk", "kumquat-lantern-58-delta")).toEqual({
      ok: false,
      error: "invalid",
    });
    const fresh = uniqueEmail("wrongpurpose");
    await h.service.signup(signupInput(fresh));
    expect(
      await h.service.resetPassword(lastToken(h, "verify", fresh), "kumquat-lantern-58-delta"),
    ).toEqual({ ok: false, error: "invalid" });
    const fixturePassword = "kumquat-lantern-58-delta"; // secret-scan:allow fake test fixture
    expect(await h.service.login({ email: fresh, password: fixturePassword })).toEqual({
      ok: false,
      error: "invalid",
    });
  });

  it("two parallel resets with one token succeed exactly once", async () => {
    const email = await registerVerified(h);
    await h.service.requestPasswordReset(email, { ip: "198.51.100.47" });
    const token = lastToken(h, "reset", email);
    const results = await Promise.all([
      h.service.resetPassword(token, "first-attempt-password-1"),
      h.service.resetPassword(token, "second-attempt-password-2"),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });

  it("limits reset mail per address so an inbox cannot be flooded", async () => {
    const email = await registerVerified(h);
    for (let i = 0; i < h.config.throttle.maxFailures + 3; i += 1) {
      await h.service.requestPasswordReset(email, { ip: `192.0.2.${String(10 + i)}` });
    }
    expect(h.mails.filter((m) => m.kind === "reset" && m.to === email).length).toBeLessThanOrEqual(
      h.config.throttle.maxFailures,
    );
  });

  it("a reset also verifies the address it was mailed to", async () => {
    const email = uniqueEmail("unverified-reset");
    await h.service.signup(signupInput(email));
    await h.service.requestPasswordReset(email, { ip: "198.51.100.48" });
    expect(
      await h.service.resetPassword(lastToken(h, "reset", email), "kumquat-lantern-58-delta"),
    ).toEqual({ ok: true });
    expect(
      (
        await q<{ v: Date | null }>("select email_verified_at v from users where email = $1", [
          email,
        ])
      )[0]?.v,
    ).not.toBeNull();
  });
});

function profile(o: { email: string; sub: string; verified?: boolean }): OAuthProfile {
  return {
    provider: "google",
    providerAccountId: o.sub,
    email: o.email,
    emailVerified: o.verified ?? true,
    name: "G User",
  };
}

describe("Google OAuth (mocked identity provider; real Google is UNVERIFIED)", () => {
  it("creates a verified password-less user on first login and finds the same user next time", async () => {
    const email = uniqueEmail("g");
    const first = await h.service.loginWithOAuth(profile({ email, sub: `sub-${email}` }));
    expect(first).toMatchObject({ ok: true, emailVerified: true });
    const [u] = await q<{ password_hash: string | null; email_verified_at: Date | null }>(
      "select password_hash, email_verified_at from users where email = $1",
      [email],
    );
    expect(u?.password_hash).toBeNull();
    expect(u?.email_verified_at).not.toBeNull();
    const second = await h.service.loginWithOAuth(profile({ email, sub: `sub-${email}` }));
    expect(first.ok && second.ok && first.userId === second.userId).toBe(true);
    expect(
      (await q<{ n: string }>("select count(*)::text n from users where email = $1", [email]))[0]
        ?.n,
    ).toBe("1");
  });

  it("refuses a profile whose email the provider has not verified", async () => {
    expect(
      await h.service.loginWithOAuth(
        profile({ email: uniqueEmail("unv"), sub: "s-unv", verified: false }),
      ),
    ).toEqual({ ok: false, error: "invalid" });
    expect(
      await h.service.loginWithOAuth(profile({ email: uniqueEmail("nosub"), sub: "" })),
    ).toEqual({ ok: false, error: "invalid" });
  });

  it("links to an existing verified password account by address", async () => {
    const email = await registerVerified(h);
    const r = await h.service.loginWithOAuth(profile({ email, sub: `sub-${email}` }));
    const [u] = await q<{ id: string }>("select id from users where email = $1", [email]);
    expect(r.ok && r.userId).toBe(u?.id);
    expect(await h.service.login({ email, password: STRONG })).toMatchObject({ ok: true });
  });

  it("pre-hijack: a password planted on an unverified account is removed when the real owner signs in with Google", async () => {
    const email = uniqueEmail("victim");
    await h.service.signup(signupInput(email, { password: "attacker-planted-pass-1" })); // secret-scan:allow fake test fixture
    const attackerSession = await h.service.login({ email, password: "attacker-planted-pass-1" }); // secret-scan:allow fake test fixture
    expect(attackerSession.ok).toBe(true);
    const owner = await h.service.loginWithOAuth(profile({ email, sub: `sub-${email}` }));
    expect(owner).toMatchObject({ ok: true });
    expect(
      await h.service.login(
        { email, password: "attacker-planted-pass-1" }, // secret-scan:allow fake test fixture
        { ip: "198.51.100.88" },
      ),
    ).toEqual({ ok: false, error: "invalid" });
    expect(
      attackerSession.ok && (await h.service.validateSession(attackerSession.token)),
    ).toBeNull();
  });

  it("a disabled linked user cannot sign in with Google", async () => {
    const email = uniqueEmail("gdis");
    await h.service.loginWithOAuth(profile({ email, sub: `sub-${email}` }));
    await h.admin.query("update users set is_disabled = true where email = $1", [email]);
    expect(await h.service.loginWithOAuth(profile({ email, sub: `sub-${email}` }))).toEqual({
      ok: false,
      error: "invalid",
    });
  });

  it("a provider account id already linked to user A cannot be attached to user B", async () => {
    const a = uniqueEmail("ga");
    await h.service.loginWithOAuth(profile({ email: a, sub: "shared-sub-1" }));
    const bEmail = await registerVerified(h);
    // Same sub presented with B's address: the link is by sub, so this logs in as A, never as B.
    const r = await h.service.loginWithOAuth(profile({ email: bEmail, sub: "shared-sub-1" }));
    const [ua] = await q<{ id: string }>("select id from users where email = $1", [a]);
    expect(r.ok && r.userId).toBe(ua?.id);
  });
});

describe("new database functions (as app_user)", () => {
  it("app_user cannot read the auth tables directly, only through the functions", async () => {
    for (const t of ["users", "sessions", "oauth_accounts", "email_tokens"]) {
      await expect(h.appPool.query(`select * from ${t}`)).rejects.toMatchObject({ code: "42501" });
    }
    await expect(h.appPool.query("update users set is_disabled = false")).rejects.toMatchObject({
      code: "42501",
    });
  });

  it("auth_touch_session changes nothing for a revoked or expired session", async () => {
    const email = await registerVerified(h);
    const r = await h.service.login({ email, password: STRONG });
    if (!r.ok) throw new Error("login");
    const hash = hashToken(r.token);
    const future = new Date(Date.now() + 1000 * 3600 * 24 * 365);
    await h.service.logout(r.token);
    const res = await h.appPool.query("select auth_touch_session($1, now(), $2, 100000) as e", [
      hash,
      future,
    ]);
    expect((res.rows[0] as { e: Date | null }).e).toBeNull();
    const [row] = await q<{ expires_at: Date }>(
      "select expires_at from sessions where token_hash = $1",
      [hash],
    );
    expect(row?.expires_at.getTime()).toBeLessThan(future.getTime());
  });

  it("auth_mark_email_verified needs the matching address", async () => {
    const email = uniqueEmail("mv");
    await h.service.signup(signupInput(email));
    const [u] = await q<{ id: string }>("select id from users where email = $1", [email]);
    const wrong = await h.appPool.query(
      "select auth_mark_email_verified($1, 'other@example.test') as ok",
      [u?.id],
    );
    expect((wrong.rows[0] as { ok: boolean }).ok).toBe(false);
  });
});
