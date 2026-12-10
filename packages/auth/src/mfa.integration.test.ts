// MFA against real PostgreSQL: the store functions of migration 0034, as the unprivileged app role.
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createKeyring } from "@seo-geo/core/crypto";
import { createHarness, stopCluster, uniqueEmail, type Harness } from "./harness.ts";
import { MFA_MAX_FAILURES, MfaService } from "./mfa.ts";
import { PgMfaStore } from "./pg-mfa-store.ts";
import { base32Decode, hotp, totpCounter } from "./totp.ts";

let h: Harness;
let mfa: MfaService;
let now = new Date("2026-12-10T10:00:00Z");
beforeAll(async () => {
  h = await createHarness();
  mfa = new MfaService({
    store: new PgMfaStore(h.appPool),
    keyring: createKeyring({ current: randomBytes(32).toString("base64") }),
    issuer: "Rasad Test",
    now: () => now,
  });
}, 120_000);
afterAll(async () => {
  await h.close();
  await stopCluster();
});

async function newUser(): Promise<string> {
  const r = await h.appPool.query<{ id: string }>(
    "select auth_create_user($1, null, null, 'en') as id",
    [uniqueEmail("mfa")],
  );
  const id = r.rows[0]?.id;
  if (id === undefined) throw new Error("no user");
  return id;
}
const code = (secret: Buffer, steps = 0): string => hotp(secret, totpCounter(now) + steps);
const wrong = (secret: Buffer): string => {
  const ok = new Set([-1, 0, 1].map((s) => code(secret, s)));
  for (let n = 0; n < 1000; n += 1) {
    const c = String(n).padStart(6, "0");
    if (!ok.has(c)) return c;
  }
  throw new Error("unreachable");
};
async function enroll(userId: string) {
  const start = await mfa.beginEnrollment(userId, "a@example.com");
  if (!start.ok) throw new Error("start");
  const secret = base32Decode(start.secret);
  if (secret === null) throw new Error("secret");
  const done = await mfa.confirmEnrollment(userId, code(secret));
  if (!done.ok) throw new Error("confirm");
  now = new Date(now.getTime() + 30_000);
  return { secret, recovery: done.recoveryCodes, base32: start.secret };
}

describe("MFA on PostgreSQL", () => {
  it("app_user cannot read or write the MFA tables directly", async () => {
    for (const sql of [
      "select * from user_mfa",
      "select * from mfa_recovery_codes",
      "insert into user_mfa (user_id, secret_enc) values (gen_random_uuid(), 'x')",
      "update user_mfa set failed_attempts = 0",
    ]) {
      await expect(h.appPool.query(sql), sql).rejects.toThrow(/permission denied/);
    }
  });

  it("stores only ciphertext and hashes", async () => {
    const u = await newUser();
    const e = await enroll(u);
    const row = (
      await h.admin.query<{ secret_enc: string }>(
        "select secret_enc from user_mfa where user_id = $1",
        [u],
      )
    ).rows[0];
    expect(row?.secret_enc).not.toContain(e.base32);
    const hashes = (
      await h.admin.query<{ code_hash: string }>(
        "select code_hash from mfa_recovery_codes where user_id = $1",
        [u],
      )
    ).rows;
    expect(hashes).toHaveLength(10);
    for (const r of hashes) {
      expect(r.code_hash).toMatch(/^[0-9a-f]{64}$/);
      for (const rc of e.recovery) expect(r.code_hash).not.toContain(rc);
    }
  });

  it("verify, replay, wrong and expired codes on a real database", async () => {
    const u = await newUser();
    const e = await enroll(u);
    const good = code(e.secret);
    expect(await mfa.verify(u, good)).toEqual({ ok: true, method: "totp" });
    expect(await mfa.verify(u, good)).toEqual({ ok: false, reason: "invalid" });
    now = new Date(now.getTime() + 30_000);
    expect(await mfa.verify(u, wrong(e.secret))).toEqual({ ok: false, reason: "invalid" });
    expect(await mfa.verify(u, code(e.secret, -3))).toEqual({ ok: false, reason: "invalid" });
  });

  it("parallel requests with one code: exactly one passes", async () => {
    const u = await newUser();
    const e = await enroll(u);
    const c = code(e.secret);
    const results = await Promise.all([1, 2, 3, 4, 5, 6].map(() => mfa.verify(u, c)));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });

  it("a recovery code works once, also under parallel use", async () => {
    const u = await newUser();
    const e = await enroll(u);
    const rc = e.recovery[0] ?? "";
    const results = await Promise.all([1, 2, 3, 4].map(() => mfa.verify(u, rc)));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await mfa.verify(u, rc)).toEqual({ ok: false, reason: "invalid" });
    expect((await mfa.status(u)).recoveryCodesLeft).toBe(9);
  });

  it("locks after repeated failures, refuses the right code, then unlocks", async () => {
    const u = await newUser();
    const e = await enroll(u);
    let last: unknown;
    for (let i = 0; i < MFA_MAX_FAILURES; i += 1) last = await mfa.verify(u, wrong(e.secret));
    expect(last).toEqual({ ok: false, reason: "locked" });
    expect(await mfa.verify(u, code(e.secret))).toEqual({ ok: false, reason: "locked" });
    now = new Date(now.getTime() + 16 * 60_000);
    expect(await mfa.verify(u, code(e.secret))).toEqual({ ok: true, method: "totp" });
  });

  it("one user's code and recovery codes never work for another user", async () => {
    const a = await newUser();
    const b = await newUser();
    const ea = await enroll(a);
    const eb = await enroll(b);
    expect((await mfa.verify(b, code(ea.secret))).ok).toBe(false);
    expect((await mfa.verify(b, ea.recovery[0] ?? "")).ok).toBe(false);
    expect((await mfa.verify(b, code(eb.secret))).ok).toBe(true);
  });

  it("disable needs a code, then turns MFA off and kills the recovery codes; re-enrollment works", async () => {
    const u = await newUser();
    const e = await enroll(u);
    expect(await mfa.disable(u, wrong(e.secret))).toEqual({ ok: false, reason: "invalid" });
    expect((await mfa.status(u)).enabled).toBe(true);
    expect(await mfa.disable(u, code(e.secret))).toEqual({ ok: true });
    expect(await mfa.status(u)).toEqual({ enabled: false, recoveryCodesLeft: 0 });
    expect(await mfa.verify(u, e.recovery[1] ?? "")).toEqual({ ok: false, reason: "not_enrolled" });
    const again = await enroll(u);
    expect(again.base32).not.toBe(e.base32);
    expect((await mfa.status(u)).recoveryCodesLeft).toBe(10);
    const kept = await h.admin.query<{ n: string }>(
      "select count(*)::text as n from mfa_recovery_codes where user_id = $1",
      [u],
    );
    expect(Number(kept.rows[0]?.n)).toBe(20); // old codes are kept, marked used: nothing deleted
  });

  it("regenerate replaces the recovery codes", async () => {
    const u = await newUser();
    const e = await enroll(u);
    const fresh = await mfa.regenerateRecoveryCodes(u, code(e.secret));
    if (!fresh.ok) throw new Error("regen");
    expect((await mfa.verify(u, e.recovery[2] ?? "")).ok).toBe(false);
    expect(await mfa.verify(u, fresh.recoveryCodes[0] ?? "")).toEqual({
      ok: true,
      method: "recovery",
    });
  });

  it("a second enrollment start while MFA is on is refused and the secret is unchanged", async () => {
    const u = await newUser();
    const e = await enroll(u);
    expect(await mfa.beginEnrollment(u, "a@example.com")).toEqual({
      ok: false,
      reason: "already_enabled",
    });
    expect((await mfa.verify(u, code(e.secret))).ok).toBe(true);
  });
});
