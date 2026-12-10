import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createKeyring } from "@seo-geo/core/crypto";
import { InMemoryMfaStore, MFA_LOCK_MINUTES, MFA_MAX_FAILURES, MfaService } from "./mfa.ts";
import { base32Decode, hotp, totpCounter } from "./totp.ts";

const USER = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";
function decodeSecret(text: string): Buffer {
  const b = base32Decode(text);
  if (b === null) throw new Error("bad secret");
  return b;
}
const key = () => randomBytes(32).toString("base64");

function setup() {
  const clock = { t: new Date("2026-12-10T10:00:00Z") };
  const store = new InMemoryMfaStore();
  const keyring = createKeyring({ current: key() });
  const mfa = new MfaService({ store, keyring, issuer: "Rasad Test", now: () => clock.t });
  const advance = (seconds: number) => {
    clock.t = new Date(clock.t.getTime() + seconds * 1000);
  };
  const codeAt = (secret: Buffer, offsetSteps = 0) =>
    hotp(secret, totpCounter(clock.t) + offsetSteps);
  const wrong = (secret: Buffer) => {
    const good = new Set([-1, 0, 1].map((s) => codeAt(secret, s)));
    for (let n = 0; n < 1000; n += 1) {
      const c = String(n).padStart(6, "0");
      if (!good.has(c)) return c;
    }
    throw new Error("unreachable");
  };
  return { mfa, store, keyring, clock, advance, codeAt, wrong };
}

async function enrolled(s = setup()) {
  const start = await s.mfa.beginEnrollment(USER, "a@example.com");
  if (!start.ok) throw new Error("start");
  const secret = decodeSecret(start.secret);
  const done = await s.mfa.confirmEnrollment(USER, s.codeAt(secret));
  if (!done.ok) throw new Error("confirm");
  s.advance(30); // the enrollment code's step is used; move to a fresh step
  return { ...s, secret, recoveryCodes: done.recoveryCodes };
}

describe("enrollment", () => {
  it("returns the secret and otpauth link once, and stores the secret encrypted", async () => {
    const s = setup();
    const start = await s.mfa.beginEnrollment(USER, "a@example.com");
    expect(start.ok).toBe(true);
    if (!start.ok) return;
    expect(start.otpauthUri).toContain(`secret=${start.secret}`);
    const rec = await s.store.get(USER);
    expect(rec?.secretEnc).toBeDefined();
    expect(rec?.secretEnc).not.toContain(start.secret);
    expect(JSON.stringify(rec)).not.toContain(start.secret);
    expect(rec?.enabledAt).toBeNull();
  });
  it("is not protecting the account until the first code is confirmed", async () => {
    const s = setup();
    await s.mfa.beginEnrollment(USER, "a@example.com");
    expect(await s.mfa.verify(USER, "123456")).toEqual({ ok: false, reason: "not_enrolled" });
    expect(await s.mfa.status(USER)).toEqual({ enabled: false, recoveryCodesLeft: 0 });
  });
  it("confirms with a right code, gives 10 recovery codes, and refuses a second start", async () => {
    const e = await enrolled();
    expect(e.recoveryCodes).toHaveLength(10);
    expect(await e.mfa.status(USER)).toEqual({ enabled: true, recoveryCodesLeft: 10 });
    expect(await e.mfa.beginEnrollment(USER, "a@example.com")).toEqual({
      ok: false,
      reason: "already_enabled",
    });
  });
  it("refuses a wrong confirmation code and keeps MFA off", async () => {
    const s = setup();
    const start = await s.mfa.beginEnrollment(USER, "a@example.com");
    if (!start.ok) throw new Error("start");
    const secret = decodeSecret(start.secret);
    expect(await s.mfa.confirmEnrollment(USER, s.wrong(secret))).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect((await s.mfa.status(USER)).enabled).toBe(false);
  });
  it("confirm without a start, or after it is already on, is refused", async () => {
    const s = setup();
    expect(await s.mfa.confirmEnrollment(USER, "123456")).toEqual({
      ok: false,
      reason: "not_pending",
    });
    const e = await enrolled();
    expect(await e.mfa.confirmEnrollment(USER, e.codeAt(e.secret))).toEqual({
      ok: false,
      reason: "not_pending",
    });
  });
});

describe("verify: wrong, expired, replay, locked", () => {
  it("accepts the current code", async () => {
    const e = await enrolled();
    expect(await e.mfa.verify(USER, e.codeAt(e.secret))).toEqual({ ok: true, method: "totp" });
  });
  it("wrong code: invalid", async () => {
    const e = await enrolled();
    expect(await e.mfa.verify(USER, e.wrong(e.secret))).toEqual({ ok: false, reason: "invalid" });
  });
  it("expired code (older than one step of drift): invalid, same answer as wrong", async () => {
    const e = await enrolled();
    const old = e.codeAt(e.secret, -3);
    expect(await e.mfa.verify(USER, old)).toEqual({ ok: false, reason: "invalid" });
  });
  it("a code that was valid a moment ago stops working after the window passes", async () => {
    const e = await enrolled();
    const code = e.codeAt(e.secret);
    e.advance(30 * 3);
    expect(await e.mfa.verify(USER, code)).toEqual({ ok: false, reason: "invalid" });
  });
  it("replay: the same code twice, the second is invalid", async () => {
    const e = await enrolled();
    const code = e.codeAt(e.secret);
    expect(await e.mfa.verify(USER, code)).toEqual({ ok: true, method: "totp" });
    expect(await e.mfa.verify(USER, code)).toEqual({ ok: false, reason: "invalid" });
  });
  it("replay: an older step's code after a newer one was used is invalid", async () => {
    const e = await enrolled();
    const older = e.codeAt(e.secret, -1);
    const current = e.codeAt(e.secret);
    expect(await e.mfa.verify(USER, current)).toEqual({ ok: true, method: "totp" });
    expect(await e.mfa.verify(USER, older)).toEqual({ ok: false, reason: "invalid" });
  });
  it("parallel requests with one code: exactly one passes", async () => {
    const e = await enrolled();
    const code = e.codeAt(e.secret);
    const results = await Promise.all([1, 2, 3, 4].map(() => e.mfa.verify(USER, code)));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });
  it("the enrollment code cannot be replayed as a login code", async () => {
    const s = setup();
    const start = await s.mfa.beginEnrollment(USER, "a@example.com");
    if (!start.ok) throw new Error("start");
    const secret = decodeSecret(start.secret);
    const code = s.codeAt(secret);
    expect((await s.mfa.confirmEnrollment(USER, code)).ok).toBe(true);
    expect(await s.mfa.verify(USER, code)).toEqual({ ok: false, reason: "invalid" });
  });
  it(`locks after ${String(MFA_MAX_FAILURES)} failures, refuses even the right code, and unlocks after ${String(MFA_LOCK_MINUTES)} minutes`, async () => {
    const e = await enrolled();
    let last: unknown;
    for (let i = 0; i < MFA_MAX_FAILURES; i += 1)
      last = await e.mfa.verify(USER, e.wrong(e.secret));
    expect(last).toEqual({ ok: false, reason: "locked" });
    expect(await e.mfa.verify(USER, e.codeAt(e.secret))).toEqual({ ok: false, reason: "locked" });
    e.advance(MFA_LOCK_MINUTES * 60 - 5);
    expect(await e.mfa.verify(USER, e.codeAt(e.secret))).toEqual({ ok: false, reason: "locked" });
    e.advance(10);
    expect(await e.mfa.verify(USER, e.codeAt(e.secret))).toEqual({ ok: true, method: "totp" });
  });
  it("a locked account also refuses recovery codes", async () => {
    const e = await enrolled();
    for (let i = 0; i < MFA_MAX_FAILURES; i += 1) await e.mfa.verify(USER, e.wrong(e.secret));
    expect(await e.mfa.verify(USER, e.recoveryCodes[0])).toEqual({ ok: false, reason: "locked" });
    expect((await e.mfa.status(USER)).recoveryCodesLeft).toBe(10);
  });
  it("a success clears earlier failures", async () => {
    const e = await enrolled();
    for (let i = 0; i < MFA_MAX_FAILURES - 1; i += 1) await e.mfa.verify(USER, e.wrong(e.secret));
    expect((await e.mfa.verify(USER, e.codeAt(e.secret))).ok).toBe(true);
    e.advance(30);
    for (let i = 0; i < MFA_MAX_FAILURES - 1; i += 1) {
      expect(await e.mfa.verify(USER, e.wrong(e.secret))).toEqual({ ok: false, reason: "invalid" });
    }
  });
  it("junk input is invalid, never an error", async () => {
    const e = await enrolled();
    for (const bad of [undefined, null, 123456, {}, [], "", "   ", "1".repeat(5000)]) {
      const r = await e.mfa.verify(USER, bad);
      expect(r.ok).toBe(false);
    }
  });
  it("a user with no MFA gets not_enrolled, and one user's code does not work for another", async () => {
    const e = await enrolled();
    expect(await e.mfa.verify(OTHER, e.codeAt(e.secret))).toEqual({
      ok: false,
      reason: "not_enrolled",
    });
    const start = await e.mfa.beginEnrollment(OTHER, "b@example.com");
    if (!start.ok) throw new Error("start");
    const otherSecret = decodeSecret(start.secret);
    expect((await e.mfa.confirmEnrollment(OTHER, e.codeAt(otherSecret))).ok).toBe(true);
    e.advance(30);
    expect((await e.mfa.verify(OTHER, e.codeAt(e.secret))).ok).toBe(false);
  });
  it("a secret copied to another user's row does not decrypt (bound to the user id)", async () => {
    const e = await enrolled();
    const rec = await e.store.get(USER);
    await e.store.putPending(OTHER, rec?.secretEnc ?? "");
    await e.store.enable(OTHER, -1, [], e.clock.t);
    expect((await e.mfa.verify(OTHER, e.codeAt(e.secret))).ok).toBe(false);
  });
  it("an unreadable stored secret is a failed check, never a pass", async () => {
    const e = await enrolled();
    const other = new MfaService({
      store: e.store,
      keyring: createKeyring({ current: key() }),
      issuer: "x",
      now: () => e.clock.t,
    });
    expect((await other.verify(USER, e.codeAt(e.secret))).ok).toBe(false);
  });
});

describe("recovery codes", () => {
  it("each works once, in any case or spacing, and then never again", async () => {
    const e = await enrolled();
    const code = e.recoveryCodes[0] ?? "";
    const spaced = `${code.slice(0, 5)}-${code.slice(5)}`.toLowerCase();
    expect(await e.mfa.verify(USER, spaced)).toEqual({ ok: true, method: "recovery" });
    expect(await e.mfa.verify(USER, code)).toEqual({ ok: false, reason: "invalid" });
    expect((await e.mfa.status(USER)).recoveryCodesLeft).toBe(9);
  });
  it("parallel use of one recovery code: exactly one passes", async () => {
    const e = await enrolled();
    const results = await Promise.all([1, 2, 3].map(() => e.mfa.verify(USER, e.recoveryCodes[1])));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });
  it("a made-up recovery code is invalid and counts as a failure", async () => {
    const e = await enrolled();
    for (let i = 0; i < MFA_MAX_FAILURES - 1; i += 1) {
      expect(await e.mfa.verify(USER, "ABCDEFGHJK")).toEqual({ ok: false, reason: "invalid" });
    }
    expect(await e.mfa.verify(USER, "ABCDEFGHJK")).toEqual({ ok: false, reason: "locked" });
  });
  it("a recovery code of another user does not work", async () => {
    const e = await enrolled();
    const start = await e.mfa.beginEnrollment(OTHER, "b@example.com");
    if (!start.ok) throw new Error("start");
    const s2 = decodeSecret(start.secret);
    const done = await e.mfa.confirmEnrollment(OTHER, e.codeAt(s2));
    if (!done.ok) throw new Error("confirm");
    expect((await e.mfa.verify(USER, done.recoveryCodes[0])).ok).toBe(false);
  });
  it("stores only hashes, never the codes", async () => {
    const e = await enrolled();
    expect(
      JSON.stringify([...(e.store as unknown as { recovery: Map<string, Set<string>> }).recovery]),
    ).not.toContain(e.recoveryCodes[0]);
  });
});

describe("disable and regenerate need a valid code", () => {
  it("disable with a wrong code does nothing", async () => {
    const e = await enrolled();
    expect(await e.mfa.disable(USER, e.wrong(e.secret))).toEqual({ ok: false, reason: "invalid" });
    expect((await e.mfa.status(USER)).enabled).toBe(true);
  });
  it("disable with a right code removes MFA, and a fresh enrollment is possible", async () => {
    const e = await enrolled();
    expect(await e.mfa.disable(USER, e.codeAt(e.secret))).toEqual({ ok: true });
    expect((await e.mfa.status(USER)).enabled).toBe(false);
    expect((await e.mfa.beginEnrollment(USER, "a@example.com")).ok).toBe(true);
  });
  it("disable with a recovery code works once", async () => {
    const e = await enrolled();
    expect(await e.mfa.disable(USER, e.recoveryCodes[2])).toEqual({ ok: true });
    expect(await e.mfa.disable(USER, e.recoveryCodes[2])).toEqual({
      ok: false,
      reason: "not_enrolled",
    });
  });
  it("disable on a locked account is refused", async () => {
    const e = await enrolled();
    for (let i = 0; i < MFA_MAX_FAILURES; i += 1) await e.mfa.verify(USER, e.wrong(e.secret));
    expect(await e.mfa.disable(USER, e.codeAt(e.secret))).toEqual({ ok: false, reason: "locked" });
    expect((await e.mfa.status(USER)).enabled).toBe(true);
  });
  it("regenerate needs a valid code, and the old codes stop working", async () => {
    const e = await enrolled();
    expect((await e.mfa.regenerateRecoveryCodes(USER, e.wrong(e.secret))).ok).toBe(false);
    const fresh = await e.mfa.regenerateRecoveryCodes(USER, e.codeAt(e.secret));
    expect(fresh.ok).toBe(true);
    if (!fresh.ok) return;
    expect(fresh.recoveryCodes).toHaveLength(10);
    expect((await e.mfa.verify(USER, e.recoveryCodes[3])).ok).toBe(false);
    expect(await e.mfa.verify(USER, fresh.recoveryCodes[0])).toEqual({
      ok: true,
      method: "recovery",
    });
  });
});

describe("secrets never leak", () => {
  it("no result of any call contains the secret, a code, or a hash (other than the one-time shows)", async () => {
    const e = await enrolled();
    const results = [
      await e.mfa.verify(USER, e.wrong(e.secret)),
      await e.mfa.verify(USER, "ABCDEFGHJK"),
      await e.mfa.status(USER),
    ];
    const text = JSON.stringify(results);
    expect(text).not.toContain(e.secret.toString("hex"));
    expect(text).not.toMatch(/[0-9a-f]{64}/);
    expect(text).not.toContain("secretEnc");
  });
});
