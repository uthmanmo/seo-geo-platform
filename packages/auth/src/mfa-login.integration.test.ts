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

  it("a wrong code starts no session, and the pending token is single-use", async () => {
    const { id, email } = await newUser();
    const secret = await enroll(id);
    const first = await login(email);
    if (first.ok || first.error !== "mfa_required") throw new Error("expected mfa_required");
    const wrong = hotp(secret, totpCounter(h.now()) + 7);
    expect(await h.service.completeMfaLogin(first.pendingToken, wrong)).toEqual({
      ok: false,
      error: "invalid",
    });
    // The token was consumed by the failed attempt: even the right code cannot reuse it.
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
