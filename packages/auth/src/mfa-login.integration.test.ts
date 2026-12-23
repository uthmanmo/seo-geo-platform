// MFA at login (item 7, wiring slice) against the real store. With no gate wired, login is unchanged
// (covered by auth.integration.test.ts); with a gate, a correct password is not enough.
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createKeyring } from "@seo-geo/core/crypto";
import {
  createHarness,
  signupInput,
  stopCluster,
  STRONG,
  uniqueEmail,
  type Harness,
} from "./harness.ts";
import { mfaGateFromService, type LoginMfa } from "./mfa-login.ts";
import { MfaService } from "./mfa.ts";
import { PgMfaStore } from "./pg-mfa-store.ts";
import { base32Decode, hotp, totpCounter } from "./totp.ts";

let h: Harness;
let gate: LoginMfa;
let mfaService: MfaService;

beforeAll(async () => {
  // The gate is wired into the harness service but reads the MfaService lazily, because the MfaService
  // needs the harness pool, which only exists after the harness is built.
  const lazy: LoginMfa = {
    required: (userId) => gate.required(userId),
    verify: (userId, code) => gate.verify(userId, code),
  };
  h = await createHarness({}, { mfa: lazy });
  mfaService = new MfaService({
    store: new PgMfaStore(h.appPool),
    keyring: createKeyring({ current: randomBytes(32).toString("base64") }),
    issuer: "Rasad Test",
    now: () => h.now(),
  });
  gate = mfaGateFromService(mfaService);
}, 120_000);
afterAll(async () => {
  await h.close();
  await stopCluster();
});

async function newUser(): Promise<{ id: string; email: string }> {
  const email = uniqueEmail("mfa-login");
  expect(await h.service.signup(signupInput(email))).toEqual({ ok: true });
  const r = await h.admin.query<{ id: string }>("select id from users where email = $1", [email]);
  const id = r.rows[0]?.id;
  if (id === undefined) throw new Error("no user");
  return { id, email };
}

async function enroll(userId: string): Promise<Buffer> {
  const begin = await mfaService.beginEnrollment(userId, "t@example.test");
  if (!begin.ok) throw new Error("begin");
  const secret = base32Decode(begin.secret);
  if (secret === null) throw new Error("bad secret");
  const confirm = await mfaService.confirmEnrollment(userId, hotp(secret, totpCounter(h.now())));
  if (!confirm.ok) throw new Error("confirm");
  return secret;
}

const login = (email: string) => h.service.login({ email, password: STRONG });

describe("login with an MFA gate", () => {
  it("a user without MFA logs in as before", async () => {
    const { email } = await newUser();
    const r = await login(email);
    expect(r.ok).toBe(true);
  });

  it("an enrolled user gets a pending token, not a session, and completes with a code", async () => {
    const { id, email } = await newUser();
    const secret = await enroll(id);
    const first = await login(email);
    expect(first.ok).toBe(false);
    if (first.ok || first.error !== "mfa_required") throw new Error("expected mfa_required");
    const done = await h.service.completeMfaLogin(
      first.pendingToken,
      hotp(secret, totpCounter(h.now()) + 1),
    );
    expect(done.ok).toBe(true);
    if (done.ok) {
      expect(await h.service.validateSession(done.token)).toMatchObject({ userId: id });
    }
  });

  it("a wrong code starts no session but lets the user retry; a pass spends the token once", async () => {
    const { id, email } = await newUser();
    const secret = await enroll(id);
    const first = await login(email);
    if (first.ok || first.error !== "mfa_required") throw new Error("expected mfa_required");
    const wrong = hotp(secret, totpCounter(h.now()) + 7);
    expect(await h.service.completeMfaLogin(first.pendingToken, wrong)).toEqual({
      ok: false,
      error: "invalid",
    });
    const good = await h.service.completeMfaLogin(
      first.pendingToken,
      hotp(secret, totpCounter(h.now()) + 1),
    );
    expect(good.ok).toBe(true);
    // Spent: a second use of the same token fails even with a fresh valid code.
    expect(
      await h.service.completeMfaLogin(first.pendingToken, hotp(secret, totpCounter(h.now()) + 1)),
    ).toEqual({ ok: false, error: "invalid" });
  });

  it("an expired pending token is invalid", async () => {
    const { id, email } = await newUser();
    const secret = await enroll(id);
    const first = await login(email);
    if (first.ok || first.error !== "mfa_required") throw new Error("expected mfa_required");
    h.setNow(new Date(h.now().getTime() + 6 * 60_000));
    expect(
      await h.service.completeMfaLogin(first.pendingToken, hotp(secret, totpCounter(h.now()))),
    ).toEqual({ ok: false, error: "invalid" });
  });

  it("completeMfaLogin without a wired gate or a bad token is invalid", async () => {
    const plain = await createHarness();
    try {
      expect(await plain.service.completeMfaLogin("x".repeat(64), "123456")).toEqual({
        ok: false,
        error: "invalid",
      });
    } finally {
      await plain.close();
    }
    expect(await h.service.completeMfaLogin("x".repeat(64), "123456")).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(await h.service.completeMfaLogin(undefined, "123456")).toEqual({
      ok: false,
      error: "invalid",
    });
  });
});

describe("PgMfaPendingStore", () => {
  it("stores only a hash, peeks without spending, consumes exactly once, and expires", async () => {
    const { PgMfaPendingStore } = await import("./pg-mfa-pending-store.ts");
    const store = new PgMfaPendingStore(h.appPool);
    const { id } = await newUser();
    const token = await store.create(id, new Date(Date.now() + 60_000));
    expect(await store.peek(token)).toEqual({ userId: id });
    expect(await store.peek(token)).toEqual({ userId: id });
    const [a, b] = await Promise.all([store.consume(token), store.consume(token)]);
    expect([a, b].sort()).toEqual([false, true]);
    expect(await store.peek(token)).toBeNull();
    const stored = await h.admin.query<{ token_hash: string }>(
      "select token_hash from mfa_pending_logins where user_id = $1",
      [id],
    );
    expect(stored.rows[0]?.token_hash).not.toBe(token);
    const old = await store.create(id, new Date(Date.now() - 1000));
    expect(await store.peek(old)).toBeNull();
    expect(await store.consume(old)).toBe(false);
    expect(await store.peek("short")).toBeNull();
  });
});

describe("http: login then mfa-verify", () => {
  const req = (path: string, body: unknown, cookie?: string): Request =>
    new Request(`https://app.example.test/api/auth/${path}`, {
      method: "POST",
      headers: {
        origin: "https://app.example.test",
        "content-type": "application/json",
        ...(cookie === undefined ? {} : { cookie }),
      },
      body: JSON.stringify(body),
    });

  it("password step sets only an HttpOnly pending cookie; the code step swaps it for a session", async () => {
    const { id, email } = await newUser();
    const secret = await enroll(id);
    const step1 = await h.handlers.login(req("login", { email, password: STRONG }));
    expect(step1.status).toBe(200);
    expect(await step1.json()).toEqual({ next: "mfa" });
    const cookie = step1.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(
      /^__Host-mfa_pending=[^;]+; Path=\/; Max-Age=300; HttpOnly; SameSite=Strict; Secure/,
    );
    expect(cookie).not.toContain("__Host-session");
    const pair = cookie.split(";")[0] ?? "";

    const bad = await h.handlers.mfaVerify(req("mfa-verify", { code: "000000" }, pair));
    expect(bad.status).toBe(401);
    expect(bad.headers.get("set-cookie")).toBeNull();
    const none = await h.handlers.mfaVerify(req("mfa-verify", { code: "123456" }));
    expect(none.status).toBe(401);

    const ok = await h.handlers.mfaVerify(
      req("mfa-verify", { code: hotp(secret, totpCounter(h.now()) + 1) }, pair),
    );
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ next: "verify" }); // the test user never verified the email
    const cookies = ok.headers.getSetCookie();
    expect(cookies.some((c) => c.startsWith("__Host-session=") && c.includes("HttpOnly"))).toBe(
      true,
    );
    expect(
      cookies.some((c) => c.startsWith("__Host-mfa_pending=;") && c.includes("Max-Age=0")),
    ).toBe(true);
  });
});

it("persists proof only for the new PostgreSQL session created after TOTP", async () => {
  let privateGate: LoginMfa;
  const local = await createHarness(
    {},
    {
      pgMfaPending: true,
      mfa: {
        required: (user) => privateGate.required(user),
        verify: (user, code) => privateGate.verify(user, code),
      },
    },
  );
  try {
    const mfa = new MfaService({
      store: new PgMfaStore(local.appPool),
      keyring: createKeyring({ current: randomBytes(32).toString("base64") }),
      issuer: "Synthetic review",
      now: () => local.now(),
    });
    privateGate = mfaGateFromService(mfa);
    const email = uniqueEmail("staff-totp-proof");
    await local.service.signup(signupInput(email));
    const before = await local.service.login({ email, password: STRONG });
    if (!before.ok) throw new Error("missing initial session");
    const start = await mfa.beginEnrollment(before.userId, email);
    if (!start.ok) throw new Error("missing synthetic enrollment");
    const key = base32Decode(start.secret);
    if (!key) throw new Error("missing synthetic factor");
    const confirm = await mfa.confirmEnrollment(before.userId, hotp(key, totpCounter(local.now())));
    if (!confirm.ok) throw new Error("could not confirm fixture enrollment");
    const login = () => local.service.login({ email, password: STRONG });
    const pending = await login();
    if (pending.ok || pending.error !== "mfa_required") throw new Error("expected a pending login");
    const code = hotp(key, totpCounter(local.now()) + 1);
    const after = await local.service.completeMfaLogin(pending.pendingToken, code);
    if (!after.ok) throw new Error("could not complete synthetic login");
    expect(after.sessionId).not.toBe(before.sessionId);
    expect(await local.service.validateSession(before.token)).not.toHaveProperty("totpVerified");
    expect(await local.service.validateSession(after.token)).toMatchObject({ totpVerified: true });
    await expect(local.service.completeMfaLogin(pending.pendingToken, code)).resolves.toEqual({
      ok: false,
      error: "invalid",
    });
    const recovery = confirm.recoveryCodes[0];
    const pendingRecovery = await login();
    if (!recovery || pendingRecovery.ok || pendingRecovery.error !== "mfa_required")
      throw new Error("expected a recovery fixture");
    const viaRecovery = await local.service.completeMfaLogin(
      pendingRecovery.pendingToken,
      recovery,
    );
    if (!viaRecovery.ok) throw new Error("recovery login should still work");
    expect(await local.service.validateSession(viaRecovery.token)).not.toHaveProperty(
      "totpVerified",
    );
    await local.service.logout(after.token);
    expect(await local.service.validateSession(after.token)).toBeNull();
  } finally {
    await local.close();
  }
});
