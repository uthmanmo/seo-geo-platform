import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { STRONG, createHarness, registerVerified, stopCluster, type Harness } from "./harness.ts";

import { hashToken } from "./tokens.ts";

let h: Harness;
beforeAll(async () => {
  h = await createHarness();
}, 120_000);
afterAll(async () => {
  await h.close();
  await stopCluster();
});

async function loggedIn(): Promise<{ token: string; userId: string }> {
  const email = await registerVerified(h);
  const r = await h.service.login({ email, password: STRONG });
  if (!r.ok) throw new Error("login failed");
  return { token: r.token, userId: r.userId };
}

const good = { displayName: "Sara", locale: "ar", numberingSystem: "arab" };

describe("preferences and profile", () => {
  it("reads the defaults, then saves and reads back a change", async () => {
    const s = await loggedIn();
    const before = await h.service.getPreferences(s.token);
    expect(before?.numberingSystem).toBe("latn");
    expect(await h.service.updateProfile(s.token, good)).toEqual({ ok: true });
    expect(await h.service.getPreferences(s.token)).toEqual({
      displayName: "Sara",
      locale: "ar",
      numberingSystem: "arab",
    });
  });

  it("trims the name and rejects empty, blank and over-long names", async () => {
    const s = await loggedIn();
    expect(await h.service.updateProfile(s.token, { ...good, displayName: "  Lina  " })).toEqual({
      ok: true,
    });
    expect((await h.service.getPreferences(s.token))?.displayName).toBe("Lina");
    for (const bad of ["", "   ", "x".repeat(101), 5, null, undefined]) {
      expect(await h.service.updateProfile(s.token, { ...good, displayName: bad })).toEqual({
        ok: false,
        error: "validation",
        field: "displayName",
      });
    }
    expect(
      await h.service.updateProfile(s.token, { ...good, displayName: "x".repeat(100) }),
    ).toEqual({
      ok: true,
    });
  });

  it("rejects an unknown locale or digit system and changes nothing", async () => {
    const s = await loggedIn();
    await h.service.updateProfile(s.token, good);
    expect(await h.service.updateProfile(s.token, { ...good, locale: "fr" })).toMatchObject({
      field: "locale",
    });
    expect(
      await h.service.updateProfile(s.token, { ...good, numberingSystem: "deva" }),
    ).toMatchObject({
      field: "numberingSystem",
    });
    expect(await h.service.updateProfile(s.token, "nope")).toMatchObject({ ok: false });
    expect((await h.service.getPreferences(s.token))?.displayName).toBe("Sara");
  });

  it("needs a live session: junk and logged-out tokens get unauthenticated and null", async () => {
    const s = await loggedIn();
    await h.service.logout(s.token);
    expect(await h.service.updateProfile(s.token, good)).toEqual({
      ok: false,
      error: "unauthenticated",
    });
    expect(await h.service.updateProfile("junk", good)).toEqual({
      ok: false,
      error: "unauthenticated",
    });
    expect(await h.service.getPreferences(s.token)).toBeNull();
    expect(await h.service.listSessions("junk")).toBeNull();
  });

  it("only ever changes the user behind the cookie, even if the body names another user", async () => {
    const a = await loggedIn();
    const b = await loggedIn();
    await h.service.updateProfile(b.token, { ...good, displayName: "Bee" });
    await h.service.updateProfile(a.token, { ...good, displayName: "Ay", userId: b.userId });
    expect((await h.service.getPreferences(b.token))?.displayName).toBe("Bee");
    expect((await h.service.getPreferences(a.token))?.displayName).toBe("Ay");
  });
});

describe("session list and revoke", () => {
  it("lists active sessions, marks the current one and exposes no hashes", async () => {
    const email = await registerVerified(h);
    const r1 = await h.service.login({ email, password: STRONG });
    const r2 = await h.service.login({ email, password: STRONG });
    if (!r1.ok || !r2.ok) throw new Error("login failed");
    const list = await h.service.listSessions(r1.token);
    expect(list).toHaveLength(2);
    expect(list?.filter((x) => x.current)).toHaveLength(1);
    expect(list?.find((x) => x.current)?.sessionId).toBe(r1.sessionId);
    for (const row of list ?? [])
      expect(Object.keys(row).sort()).toEqual([
        "createdAt",
        "current",
        "expiresAt",
        "lastSeenAt",
        "sessionId",
        "userAgent",
      ]);
  });

  it("revokes one of your own other sessions, and only that one", async () => {
    const email = await registerVerified(h);
    const r1 = await h.service.login({ email, password: STRONG });
    const r2 = await h.service.login({ email, password: STRONG });
    if (!r1.ok || !r2.ok) throw new Error("login failed");
    expect(await h.service.revokeSessionById(r1.token, r2.sessionId)).toBe(true);
    expect(await h.service.validateSession(r2.token)).toBeNull();
    expect(await h.service.validateSession(r1.token)).not.toBeNull();
    expect(await h.service.listSessions(r1.token)).toHaveLength(1);
    expect(await h.service.revokeSessionById(r1.token, r2.sessionId)).toBe(false);
  });

  it("cannot revoke another user's session, and answers the same as for a missing one", async () => {
    const a = await loggedIn();
    const b = await loggedIn();
    const bList = await h.service.listSessions(b.token);
    const target = bList?.[0]?.sessionId ?? "";
    expect(await h.service.revokeSessionById(a.token, target)).toBe(false);
    expect(await h.service.validateSession(b.token)).not.toBeNull();
    expect(await h.service.revokeSessionById(a.token, "00000000-0000-4000-8000-000000000000")).toBe(
      false,
    );
  });

  it("rejects non-UUID ids and dead tokens without touching the database", async () => {
    const a = await loggedIn();
    for (const bad of ["", "1; drop table sessions", "x", 7, null, undefined])
      expect(await h.service.revokeSessionById(a.token, bad)).toBe(false);
    const own = (await h.service.listSessions(a.token))?.[0]?.sessionId;
    expect(await h.service.revokeSessionById("junk", own)).toBe(false);
    expect(await h.service.validateSession(a.token)).not.toBeNull();
  });

  it("a session that has already expired is not listed", async () => {
    const email = await registerVerified(h);
    const r1 = await h.service.login({ email, password: STRONG });
    const r2 = await h.service.login({ email, password: STRONG });
    if (!r1.ok || !r2.ok) throw new Error("login failed");
    await h.admin.query(
      "update sessions set expires_at = now() - interval '1 minute' where id = $1",
      [r2.sessionId],
    );
    expect(await h.service.listSessions(r1.token)).toHaveLength(1);
  });
});

describe("sign out of other sessions", () => {
  it("keeps the exact caller and other users, updates rather than deletes, and audits only the count", async () => {
    const email = await registerVerified(h);
    const older = await h.service.login({ email, password: STRONG });
    const current = await h.service.login({ email, password: STRONG });
    const newest = await h.service.login({ email, password: STRONG });
    const expired = await h.service.login({ email, password: STRONG });
    if (!older.ok || !current.ok || !newest.ok || !expired.ok) throw new Error("login failed");
    const other = await loggedIn();
    await h.admin.query(
      "update sessions set expires_at = now() - interval '1 minute' where id = $1",
      [expired.sessionId],
    );
    expect(await h.service.revokeOtherSessions(current.token)).toEqual({ ok: true, revoked: 2 });
    expect(
      (await h.service.listSessions(current.token))?.map(({ sessionId, current }) => ({
        sessionId,
        current,
      })),
    ).toEqual([{ sessionId: current.sessionId, current: true }]);
    expect(await h.service.validateSession(older.token)).toBeNull();
    expect(await h.service.validateSession(newest.token)).toBeNull();
    expect(await h.service.validateSession(other.token)).not.toBeNull();
    const stored = await h.admin.query<{ id: string; revoked: boolean }>(
      "select id, revoked_at is not null as revoked from sessions where user_id=$1",
      [current.userId],
    );
    expect(new Map(stored.rows.map((r) => [r.id, r.revoked]))).toEqual(
      new Map([
        [older.sessionId, true],
        [current.sessionId, false],
        [newest.sessionId, true],
        [expired.sessionId, false],
      ]),
    );
    expect(await h.service.revokeOtherSessions(current.token)).toEqual({ ok: true, revoked: 0 });
    const audit = await h.admin.query(
      "select action, workspace_id, target_type, target_id, ip_hash, meta from audit_log where actor_user_id=$1 and action='auth.logout_other_sessions'",
      [current.userId],
    );
    expect(audit.rows).toEqual([
      {
        action: "auth.logout_other_sessions",
        workspace_id: null,
        target_type: "user",
        target_id: current.userId,
        ip_hash: null,
        meta: { revoked: 2 },
      },
    ]);
  });

  it("serializes competing requests so exactly one live session remains", async () => {
    const email = await registerVerified(h);
    const first = await h.service.login({ email, password: STRONG });
    const second = await h.service.login({ email, password: STRONG });
    if (!first.ok || !second.ok) throw new Error("login failed");
    const results = await Promise.all([
      h.service.revokeOtherSessions(first.token),
      h.service.revokeOtherSessions(second.token),
    ]);
    expect(results).toContainEqual({ ok: true, revoked: 1 });
    expect(results).toContainEqual({ ok: false });
    const remaining = await Promise.all([
      h.service.validateSession(first.token),
      h.service.validateSession(second.token),
    ]);
    expect(remaining.filter((session) => session !== null)).toHaveLength(1);
  });

  it("rejects a missing, expired or revoked current session without revoking another session", async () => {
    const email = await registerVerified(h);
    const expired = await h.service.login({ email, password: STRONG });
    const revoked = await h.service.login({ email, password: STRONG });
    const stays = await h.service.login({ email, password: STRONG });
    if (!expired.ok || !revoked.ok || !stays.ok) throw new Error("login failed");
    await h.admin.query(
      "update sessions set expires_at = now() - interval '1 minute' where id = $1",
      [expired.sessionId],
    );
    await h.service.logout(revoked.token);
    for (const token of ["junk", expired.token, revoked.token])
      expect(await h.service.revokeOtherSessions(token)).toEqual({ ok: false });
    for (const tokenHash of [
      "missing-fixture-hash",
      hashToken(expired.token),
      hashToken(revoked.token),
    ]) {
      const result = await h.appPool.query("select auth_revoke_other_sessions($1, $2) as result", [
        stays.userId,
        tokenHash,
      ]);
      expect(result.rows).toEqual([{ result: null }]);
    }
    const other = await loggedIn();
    const mismatch = await h.appPool.query("select auth_revoke_other_sessions($1, $2) as result", [
      stays.userId,
      hashToken(other.token),
    ]);
    expect(mismatch.rows).toEqual([{ result: null }]);
    expect(await h.service.validateSession(stays.token)).not.toBeNull();
    expect(
      (
        await h.admin.query(
          "select 1 from audit_log where actor_user_id=$1 and action='auth.logout_other_sessions'",
          [stays.userId],
        )
      ).rowCount,
    ).toBe(0);
  });
});

describe("auth audit rows through the service", () => {
  it("records login and logout, and no secret", async () => {
    const email = await registerVerified(h);
    const r = await h.service.login({ email, password: STRONG });
    if (!r.ok) throw new Error("login failed");
    await h.service.logout(r.token);
    const rows = await h.admin.query<{ action: string; meta: unknown }>(
      "select action, meta from audit_log where actor_user_id = $1 and action in ('auth.login', 'auth.logout') order by id",
      [r.userId],
    );
    expect(rows.rows.map((x) => x.action)).toEqual(["auth.login", "auth.logout"]);
    expect(JSON.stringify(rows.rows)).not.toContain(STRONG);
  });
});
