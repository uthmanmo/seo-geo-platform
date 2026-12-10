// MFA management over HTTP (enroll, status, disable, recovery regenerate). Against the real stores.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  APP_URL,
  createHarness,
  signupInput,
  stopCluster,
  STRONG,
  uniqueEmail,
  type Harness,
} from "./harness.ts";
import { base32Decode, hotp, totpCounter } from "./totp.ts";

let h: Harness;

beforeAll(async () => {
  h = await createHarness({}, { mfaService: true });
}, 120_000);
afterAll(async () => {
  await h.close();
  await stopCluster();
});

const post = (action: string, body: unknown, cookie?: string): Request =>
  new Request(`${APP_URL}/api/auth/${action}`, {
    method: "POST",
    headers: {
      origin: APP_URL,
      "content-type": "application/json",
      ...(cookie === undefined ? {} : { cookie }),
    },
    body: JSON.stringify(body),
  });

async function signedInUser(): Promise<{ id: string; email: string; cookie: string }> {
  const email = uniqueEmail("mfa-manage");
  expect(await h.service.signup(signupInput(email))).toEqual({ ok: true });
  const r = await h.service.login({ email, password: STRONG });
  if (!r.ok) throw new Error("login failed");
  return { id: r.userId, email, cookie: `${h.config.cookie.name}=${r.token}` };
}

const totp = (secretB32: string, offset = 0): string => {
  const secret = base32Decode(secretB32);
  if (secret === null) throw new Error("bad secret");
  return hotp(secret, totpCounter(h.now()) + offset);
};

describe("mfa management handlers", () => {
  it("the whole lifecycle over HTTP: status, enroll, regenerate, disable", async () => {
    const u = await signedInUser();

    expect((await h.handlers.mfaStatus(post("mfa-status", {}))).status).toBe(401); // no cookie
    const s0 = await h.handlers.mfaStatus(post("mfa-status", {}, u.cookie));
    expect(await s0.json()).toEqual({ enabled: false, recoveryCodesLeft: 0 });

    const start = await h.handlers.mfaEnrollStart(post("mfa-enroll-start", {}, u.cookie));
    expect(start.status).toBe(200);
    const begun = (await start.json()) as { secret: string; otpauthUri: string };
    expect(begun.otpauthUri).toContain("otpauth://totp/");
    expect(begun.otpauthUri).toContain(encodeURIComponent(u.email));
    expect(begun.otpauthUri).toContain("Rasad%20Test");

    const wrong = await h.handlers.mfaEnrollConfirm(
      post("mfa-enroll-confirm", { code: "000000" }, u.cookie),
    );
    expect(wrong.status).toBe(400);
    expect(((await wrong.json()) as { code: string }).code).toBe("auth.mfa_invalid");

    const confirm = await h.handlers.mfaEnrollConfirm(
      post("mfa-enroll-confirm", { code: totp(begun.secret) }, u.cookie),
    );
    expect(confirm.status).toBe(200);
    const { recoveryCodes } = (await confirm.json()) as { recoveryCodes: string[] };
    expect(recoveryCodes.length).toBeGreaterThanOrEqual(8);

    // Already enabled: starting again is a conflict, and a second confirm is not pending.
    const again = await h.handlers.mfaEnrollStart(post("mfa-enroll-start", {}, u.cookie));
    expect(again.status).toBe(409);
    expect(((await again.json()) as { code: string }).code).toBe("auth.mfa_already_enabled");

    const s1 = await h.handlers.mfaStatus(post("mfa-status", {}, u.cookie));
    expect(await s1.json()).toEqual({ enabled: true, recoveryCodesLeft: recoveryCodes.length });

    const regen = await h.handlers.mfaRecoveryRegenerate(
      // The next step, not the one enrollment consumed: the replay guard refuses a reused counter.
      post("mfa-recovery-regenerate", { code: totp(begun.secret, 1) }, u.cookie),
    );
    expect(regen.status).toBe(200);
    const codes2 = ((await regen.json()) as { recoveryCodes: string[] }).recoveryCodes;
    expect(codes2).not.toEqual(recoveryCodes);

    // Disable accepts a recovery code too.
    const off = await h.handlers.mfaDisable(post("mfa-disable", { code: codes2[0] }, u.cookie));
    expect(off.status).toBe(200);
    const s2 = await h.handlers.mfaStatus(post("mfa-status", {}, u.cookie));
    expect(await s2.json()).toEqual({ enabled: false, recoveryCodesLeft: 0 });

    // After disable, disable again is "not enrolled".
    const off2 = await h.handlers.mfaDisable(post("mfa-disable", { code: "123456" }, u.cookie));
    expect(off2.status).toBe(409);
    expect(((await off2.json()) as { code: string }).code).toBe("auth.mfa_not_enrolled");
  });
});
