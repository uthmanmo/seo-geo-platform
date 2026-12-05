import { afterAll, beforeAll, describe, expect, it } from "vitest";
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

interface Row {
  action: string;
  target_id: string | null;
  workspace_id: string | null;
  ip_hash: string | null;
  meta: unknown;
}
const rowsFor = async (userId: string): Promise<Row[]> =>
  (
    await h.admin.query<Row>(
      "select action, target_id, workspace_id, ip_hash, meta from audit_log where actor_user_id = $1 order by id",
      [userId],
    )
  ).rows;
const userId = async (email: string): Promise<string> =>
  (await h.admin.query<{ id: string }>("select id from users where email = $1", [email])).rows[0]
    ?.id ?? "";

describe("G2 audit rows written by the auth service", () => {
  it("signup, verification request and first verification are recorded, with no secret", async () => {
    const email = uniqueEmail("g2a");
    await h.service.signup(signupInput(email), { ip: "203.0.113.5" });
    const token = lastToken(h, "verify", email);
    const id = await userId(email);
    expect((await rowsFor(id)).map((r) => r.action)).toEqual([
      "auth.signup",
      "auth.verify_requested",
    ]);
    await h.service.verifyEmail(token);
    const rows = await rowsFor(id);
    expect(rows.map((r) => r.action)).toEqual([
      "auth.signup",
      "auth.verify_requested",
      "auth.email_verified",
    ]);
    expect(rows.every((r) => r.target_id === id && r.workspace_id === null)).toBe(true);
    const text = JSON.stringify(rows);
    for (const secret of [STRONG, token, sha256(token)]) expect(text).not.toContain(secret);
    const [u] = (
      await h.admin.query<{ password_hash: string }>(
        "select password_hash from users where id = $1",
        [id],
      )
    ).rows;
    expect(text).not.toContain(u?.password_hash ?? "missing");
  });

  it("verifying an already verified address writes no second email_verified row", async () => {
    const email = await registerVerified(h);
    const id = await userId(email);
    const before = (await rowsFor(id)).filter((r) => r.action === "auth.email_verified");
    expect(before).toHaveLength(1);
    const direct = await h.admin.query("select auth_mark_email_verified($1, $2)", [id, email]);
    expect(direct.rowCount).toBe(1);
    expect((await rowsFor(id)).filter((r) => r.action === "auth.email_verified")).toHaveLength(1);
  });

  it("a password reset request is recorded for a real account and for nobody else", async () => {
    const email = await registerVerified(h);
    const id = await userId(email);
    await h.service.requestPasswordReset(email, { ip: "198.51.100.9" });
    const token = lastToken(h, "reset", email);
    const rows = (await rowsFor(id)).filter((r) => r.action === "auth.reset_requested");
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(token);
    expect(JSON.stringify(rows)).not.toContain(sha256(token));
    const total = (await h.admin.query<{ n: string }>("select count(*)::text n from audit_log"))
      .rows[0]?.n;
    await h.service.requestPasswordReset(uniqueEmail("nobody"), { ip: "198.51.100.9" });
    expect(
      (await h.admin.query<{ n: string }>("select count(*)::text n from audit_log")).rows[0]?.n,
    ).toBe(total);
  });

  it("OAuth sign-up records the link with the provider name only, and a repeat login adds none", async () => {
    const email = uniqueEmail("g2o");
    const profile = {
      provider: "google" as const,
      providerAccountId: `sub-${email}`,
      email,
      emailVerified: true,
      name: "G User",
    };
    await h.service.loginWithOAuth(profile);
    const id = await userId(email);
    const links = (await rowsFor(id)).filter((r) => r.action === "auth.oauth_link");
    expect(links).toHaveLength(1);
    expect(links[0]?.meta).toEqual({ provider: "google" });
    expect(JSON.stringify(links)).not.toContain(profile.providerAccountId);
    await h.service.loginWithOAuth(profile);
    expect((await rowsFor(id)).filter((r) => r.action === "auth.oauth_link")).toHaveLength(1);
    // A duplicate link through the function itself returns null and writes nothing.
    const dup = await h.admin.query<{ r: string | null }>(
      "select auth_link_oauth_account($1, 'google', $2) as r",
      [id, profile.providerAccountId],
    );
    expect(dup.rows[0]?.r).toBeNull();
    expect((await rowsFor(id)).filter((r) => r.action === "auth.oauth_link")).toHaveLength(1);
  });

  it("a failed login for a real account is recorded with a keyed ip hash, at most once a minute", async () => {
    const email = await registerVerified(h);
    const id = await userId(email);
    for (let i = 0; i < 3; i += 1) {
      expect(
        await h.service.login({ email, password: "wrong-password-1" }, { ip: "192.0.2.77" }),
      ).toMatchObject({ ok: false });
    }
    const failed = (await rowsFor(id)).filter((r) => r.action === "auth.login_failed");
    expect(failed).toHaveLength(1);
    expect(failed[0]?.ip_hash).toMatch(/^[0-9a-f]{20,}$/);
    expect(failed[0]?.ip_hash).not.toContain("192.0.2.77");
    expect(JSON.stringify(failed)).not.toContain("wrong-password-1");
    await h.admin.query(
      "update audit_log set created_at = now() - interval '2 minutes' where actor_user_id = $1 and action = 'auth.login_failed'",
      [id],
    );
    await h.service.login({ email, password: "wrong-password-1" }, { ip: "192.0.2.77" });
    expect((await rowsFor(id)).filter((r) => r.action === "auth.login_failed")).toHaveLength(2);
  });

  it("a failed login for an unknown address writes nothing", async () => {
    const total = (await h.admin.query<{ n: string }>("select count(*)::text n from audit_log"))
      .rows[0]?.n;
    await h.service.login(
      { email: uniqueEmail("ghost"), password: "wrong-password-1" },
      { ip: "192.0.2.78" },
    );
    expect(
      (await h.admin.query<{ n: string }>("select count(*)::text n from audit_log")).rows[0]?.n,
    ).toBe(total);
    const fn = await h.admin.query<{ r: boolean }>(
      "select auth_record_login_failure('00000000-0000-0000-0000-000000000000', 'x') as r",
    );
    expect(fn.rows[0]?.r).toBe(false);
  });

  it("app_user cannot read or insert audit rows directly", async () => {
    // RLS hides every row from app_user (workspace_id is null on these rows).
    expect((await h.appPool.query("select * from audit_log")).rowCount).toBe(0);
    await expect(
      h.appPool.query("insert into audit_log (action, target_type) values ('x', 'y')"),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(h.appPool.query("select staff_members_audit()")).rejects.toMatchObject({
      code: "42501",
    });
  });

  it("an error writing the failure row does not change the answer to the caller", async () => {
    const email = await registerVerified(h);
    const store = (
      h.service as unknown as { deps: { store: { recordLoginFailure: () => Promise<void> } } }
    ).deps.store;
    const original = store.recordLoginFailure;
    store.recordLoginFailure = () => Promise.reject(new Error("db down"));
    try {
      const r = await h.service.login(
        { email, password: "wrong-password-1" },
        { ip: "192.0.2.79" },
      );
      expect(r).toMatchObject({ ok: false });
    } finally {
      store.recordLoginFailure = original;
    }
  });
});

describe("G2 staff trigger rows", () => {
  it("grant, update and revoke by the database owner are recorded with the login name and no note", async () => {
    const email = await registerVerified(h);
    const id = await userId(email);
    await h.admin.query(
      "insert into staff_members (user_id, note) values ($1, 'secret-note-xyz')",
      [id],
    );
    await h.admin.query("update staff_members set note = 'secret-note-2' where user_id = $1", [id]);
    await h.admin.query("delete from staff_members where user_id = $1", [id]);
    const rows = (
      await h.admin.query<Row>(
        "select action, target_id, workspace_id, ip_hash, meta from audit_log where target_id = $1 and action like 'staff.%' order by id",
        [id],
      )
    ).rows;
    expect(rows.map((r) => r.action)).toEqual(["staff.grant", "staff.update", "staff.revoke"]);
    expect(rows.every((r) => r.workspace_id === null)).toBe(true);
    expect(typeof (rows[0]?.meta as { db_login?: unknown }).db_login).toBe("string");
    expect(JSON.stringify(rows)).not.toContain("secret-note");
  });

  it("truncating staff_members is recorded too", async () => {
    await h.admin.query("truncate staff_members");
    const r = await h.admin.query("select 1 from audit_log where action = 'staff.truncate'");
    expect(r.rowCount).toBeGreaterThan(0);
  });
});
