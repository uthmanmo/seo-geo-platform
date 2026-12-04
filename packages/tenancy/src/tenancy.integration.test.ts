import { randomUUID } from "node:crypto";
import { createHash } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMigratedDatabase,
  startTestCluster,
  type TestCluster,
  type TestDatabase,
} from "@seo-geo/db/test-db";
import { TenantError, type TenantErrorCode } from "./errors.ts";
import type { InviteMail, InviteMailer } from "./mailer.ts";
import { WorkspaceService } from "./service.ts";
import { requireMember, withMember } from "./tenant.ts";

let cluster: TestCluster;
let db: TestDatabase;
let app: pg.Pool;
let admin: pg.Pool;
const mails: InviteMail[] = [];
const mailState = { fail: false };
const mailer: InviteMailer = {
  sendInvite: (m) => {
    if (mailState.fail) return Promise.reject(new Error("mail down"));
    mails.push(m);
    return Promise.resolve();
  },
};
let svc: WorkspaceService;

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  app = new pg.Pool({ ...db.user, max: 10 });
  admin = new pg.Pool({ ...db.admin, max: 2 });
  svc = new WorkspaceService({ pool: app, mailer });
}, 120_000);
afterAll(async () => {
  await app.end();
  await admin.end();
  await db.drop();
  await cluster.stop();
});

const sha = (s: string): string => createHash("sha256").update(s).digest("hex");
const email = (p: string): string => `${p}-${randomUUID().slice(0, 8)}@example.test`;

async function user(
  opts: { verified?: boolean; disabled?: boolean; address?: string } = {},
): Promise<{ id: string; email: string }> {
  const id = randomUUID();
  const address = opts.address ?? email("u");
  await admin.query(
    "insert into users (id, email, email_verified_at, is_disabled, display_name) values ($1, $2, $3, $4, 'Test')",
    [id, address, opts.verified === false ? null : new Date(), opts.disabled ?? false],
  );
  return { id, email: address };
}

let slugCounter = 0;
const slug = (): string => `ws-${String(Date.now())}-${String(slugCounter++)}`.slice(0, 40);

async function workspaceWith(ownerId: string): Promise<string> {
  const { id } = await svc.createWorkspace(ownerId, { name: "Team", slug: slug() });
  return id;
}

/** Adds a member through the real invite path. */
async function addMember(
  ownerId: string,
  ws: string,
  role: "viewer" | "member" | "admin",
  opts: { verified?: boolean } = {},
): Promise<{ id: string; email: string }> {
  const u = await user(opts);
  const before = mails.length;
  await svc.inviteMember(ownerId, ws, { email: u.email, role });
  const token = mails[before]?.token ?? "";
  await svc.acceptInvite(u.id, token);
  return u;
}

async function code(p: Promise<unknown>): Promise<TenantErrorCode | "no_error"> {
  try {
    await p;
    return "no_error";
  } catch (error) {
    if (error instanceof TenantError) return error.code;
    throw error;
  }
}

const roleOf = async (ws: string, uid: string): Promise<string | undefined> =>
  (
    await admin.query<{ role: string }>(
      "select role from memberships where workspace_id = $1 and user_id = $2",
      [ws, uid],
    )
  ).rows[0]?.role;

describe("creating workspaces", () => {
  it("makes the creator the only owner and audits it", async () => {
    const a = await user();
    const ws = await workspaceWith(a.id);
    expect(await roleOf(ws, a.id)).toBe("owner");
    const audit = await admin.query(
      "select action, actor_user_id from audit_log where workspace_id = $1",
      [ws],
    );
    expect(audit.rows).toEqual([{ action: "workspace.create", actor_user_id: a.id }]);
  });

  it("refuses an unverified or disabled user, and bad names and slugs", async () => {
    const unverified = await user({ verified: false });
    expect(await code(svc.createWorkspace(unverified.id, { name: "X", slug: slug() }))).toBe(
      "email_not_verified",
    );
    const disabled = await user({ disabled: true });
    expect(await code(svc.createWorkspace(disabled.id, { name: "X", slug: slug() }))).toBe(
      "forbidden",
    );
    const ok = await user();
    expect(await code(svc.createWorkspace(randomUUID(), { name: "X", slug: slug() }))).toBe(
      "forbidden",
    );
    for (const bad of [
      "",
      "ab",
      "-abc",
      "abc-",
      "a--b",
      "UPPER space",
      "admin",
      "x".repeat(41),
      "a/b",
      "اختبار",
    ]) {
      expect(await code(svc.createWorkspace(ok.id, { name: "X", slug: bad })), bad).toBe(
        "validation",
      );
    }
    expect(await code(svc.createWorkspace(ok.id, { name: "", slug: slug() }))).toBe("validation");
    expect(await code(svc.createWorkspace(ok.id, { name: "x".repeat(101), slug: slug() }))).toBe(
      "validation",
    );
    expect(await code(svc.createWorkspace(ok.id, { name: 5, slug: slug() }))).toBe("validation");
  });

  it("refuses a duplicate slug and creates nothing the second time", async () => {
    const a = await user();
    const b = await user();
    const s = slug();
    await svc.createWorkspace(a.id, { name: "One", slug: s });
    expect(await code(svc.createWorkspace(b.id, { name: "Two", slug: s.toUpperCase() }))).toBe(
      "slug_taken",
    );
    expect((await admin.query("select 1 from workspaces where slug = $1", [s])).rowCount).toBe(1);
    expect(await svc.listWorkspaces(b.id)).toEqual([]);
  });

  it("two parallel creations with one slug give exactly one workspace", async () => {
    const a = await user();
    const b = await user();
    const s = slug();
    const results = await Promise.all(
      [
        svc.createWorkspace(a.id, { name: "A", slug: s }),
        svc.createWorkspace(b.id, { name: "B", slug: s }),
      ].map(code),
    );
    expect(results.sort()).toEqual(["no_error", "slug_taken"]);
  });

  it("lists only the caller's workspaces with their role", async () => {
    const a = await user();
    const b = await user();
    const w1 = await workspaceWith(a.id);
    await workspaceWith(b.id);
    const list = await svc.listWorkspaces(a.id);
    expect(list.map((w) => [w.id, w.role])).toEqual([[w1, "owner"]]);
  });
});

describe("cross-tenant isolation", () => {
  it("another workspace's member gets the same 'forbidden' as for a workspace that does not exist", async () => {
    const a = await user();
    const b = await user();
    const w1 = await workspaceWith(a.id);
    await workspaceWith(b.id);
    for (const ws of [w1, randomUUID()]) {
      expect(await code(svc.listMembers(b.id, ws))).toBe("forbidden");
      expect(await code(svc.listInvites(b.id, ws))).toBe("forbidden");
      expect(await code(svc.inviteMember(b.id, ws, { email: email("x"), role: "member" }))).toBe(
        "forbidden",
      );
      expect(await code(svc.changeRole(b.id, ws, a.id, "viewer"))).toBe("forbidden");
      expect(await code(svc.removeMember(b.id, ws, a.id))).toBe("forbidden");
      expect(await code(requireMember(app, b.id, ws, "viewer"))).toBe("forbidden");
    }
    expect(await roleOf(w1, a.id)).toBe("owner");
  });

  it("malformed ids and injection strings are refused before any query", async () => {
    const a = await user();
    for (const bad of [
      "",
      "not-a-uuid",
      "'; drop table memberships; --",
      "00000000-0000-0000-0000-00000000000g",
      `${randomUUID()} `,
    ]) {
      expect(await code(requireMember(app, a.id, bad, "viewer")), bad).toBe("forbidden");
      expect(await code(requireMember(app, bad, randomUUID(), "viewer")), bad).toBe("forbidden");
    }
    expect((await admin.query("select to_regclass('public.memberships') as t")).rows[0]).toEqual({
      t: "memberships",
    });
  });

  it("at the database level a forged context still cannot read or write another workspace", async () => {
    const a = await user();
    const b = await user();
    const w1 = await workspaceWith(a.id);
    const w2 = await workspaceWith(b.id);
    const c = await app.connect();
    try {
      // B claims to be in W1.
      await c.query("begin");
      await c.query(
        "select set_config('app.user_id', $1, true), set_config('app.workspace_id', $2, true)",
        [b.id, w1],
      );
      expect(
        (
          await c.query("select * from memberships where workspace_id = $1 and user_id = $2", [
            w1,
            a.id,
          ])
        ).rowCount,
      ).toBe(1); // active workspace rows are visible by design
      expect(
        (
          await c.query(
            "update memberships set role = 'owner' where workspace_id = $1 and user_id = $2",
            [w1, b.id],
          )
        ).rowCount,
      ).toBe(0);
      expect(
        (
          await c.query(
            "update memberships set role = 'viewer' where workspace_id = $1 and user_id = $2",
            [w1, a.id],
          )
        ).rowCount,
      ).toBe(0);
      expect(
        (
          await c.query("delete from memberships where workspace_id = $1 and user_id = $2", [
            w1,
            a.id,
          ])
        ).rowCount,
      ).toBe(0);
      await expect(
        c.query("insert into memberships (workspace_id, user_id, role) values ($1, $2, 'owner')", [
          w1,
          b.id,
        ]),
      ).rejects.toMatchObject({ code: "42501" });
      await c.query("rollback");
      // A bare insert with no context is refused too.
      await c.query("begin");
      await expect(
        c.query("insert into memberships (workspace_id, user_id, role) values ($1, $2, 'owner')", [
          w2,
          a.id,
        ]),
      ).rejects.toMatchObject({ code: "42501" });
      await c.query("rollback");
    } finally {
      c.release();
    }
    expect(await roleOf(w1, b.id)).toBeUndefined();
    expect(await roleOf(w1, a.id)).toBe("owner");
  });

  it("a creator cannot add someone else, or a second owner row, with a direct insert", async () => {
    const a = await user();
    const b = await user();
    const ws = await workspaceWith(a.id);
    const c = await app.connect();
    try {
      await c.query("begin");
      await c.query(
        "select set_config('app.user_id', $1, true), set_config('app.workspace_id', $2, true)",
        [a.id, ws],
      );
      await expect(
        c.query("insert into memberships (workspace_id, user_id, role) values ($1, $2, 'owner')", [
          ws,
          b.id,
        ]),
      ).rejects.toMatchObject({ code: "42501" });
      await c.query("rollback");
    } finally {
      c.release();
    }
    expect(await roleOf(ws, b.id)).toBeUndefined();
  });

  it("the audit log of one workspace is invisible from another", async () => {
    const a = await user();
    const b = await user();
    const w1 = await workspaceWith(a.id);
    await workspaceWith(b.id);
    const seen = await withMember(
      app,
      b.id,
      (await svc.listWorkspaces(b.id))[0]?.id ?? "",
      "viewer",
      async (c) =>
        (await c.query("select workspace_id from audit_log")).rows.map(
          (r: { workspace_id: string }) => r.workspace_id,
        ),
    );
    expect(seen).not.toContain(w1);
    expect(seen.length).toBeGreaterThan(0);
  });

  it("no tenant setting survives on a pooled connection", async () => {
    const one = new pg.Pool({ ...db.user, max: 1 });
    try {
      const a = await user();
      const ws = await workspaceWith(a.id);
      const s1 = new WorkspaceService({ pool: one, mailer });
      await s1.listMembers(a.id, ws);
      const res = await one.query(
        "select current_setting('app.workspace_id', true) as w, current_setting('app.user_id', true) as u",
      );
      expect(res.rows[0]).toEqual({ w: "", u: "" });
      expect((await one.query("select count(*)::int n from memberships")).rows[0]).toEqual({
        n: 0,
      });
    } finally {
      await one.end();
    }
  });
});

describe("role matrix", () => {
  it("viewer and member can read members but nothing else", async () => {
    const owner = await user();
    const ws = await workspaceWith(owner.id);
    const viewer = await addMember(owner.id, ws, "viewer");
    const member = await addMember(owner.id, ws, "member");
    for (const u of [viewer, member]) {
      expect((await svc.listMembers(u.id, ws)).length).toBe(3);
      expect(await code(svc.inviteMember(u.id, ws, { email: email("n"), role: "viewer" }))).toBe(
        "forbidden",
      );
      expect(await code(svc.listInvites(u.id, ws))).toBe("forbidden");
      expect(await code(svc.changeRole(u.id, ws, owner.id, "viewer"))).toBe("forbidden");
      expect(await code(svc.changeRole(u.id, ws, u.id, "owner"))).toBe("forbidden");
      expect(await code(svc.removeMember(u.id, ws, owner.id))).toBe("forbidden");
    }
    expect(await roleOf(ws, member.id)).toBe("member");
    expect(await roleOf(ws, owner.id)).toBe("owner");
  });

  it("an admin manages members and viewers but never creates, changes or removes an owner", async () => {
    const owner = await user();
    const ws = await workspaceWith(owner.id);
    const adminU = await addMember(owner.id, ws, "admin");
    const member = await addMember(owner.id, ws, "member");
    await svc.changeRole(adminU.id, ws, member.id, "viewer");
    expect(await roleOf(ws, member.id)).toBe("viewer");
    expect(await code(svc.inviteMember(adminU.id, ws, { email: email("a"), role: "admin" }))).toBe(
      "forbidden",
    );
    expect(await code(svc.inviteMember(adminU.id, ws, { email: email("a"), role: "member" }))).toBe(
      "no_error",
    );
    expect(await code(svc.changeRole(adminU.id, ws, member.id, "owner"))).toBe("forbidden");
    expect(await code(svc.changeRole(adminU.id, ws, adminU.id, "owner"))).toBe("forbidden");
    expect(await code(svc.changeRole(adminU.id, ws, owner.id, "viewer"))).toBe("forbidden");
    expect(await code(svc.removeMember(adminU.id, ws, owner.id))).toBe("forbidden");
    expect(await roleOf(ws, owner.id)).toBe("owner");
    expect(await roleOf(ws, adminU.id)).toBe("admin");
    await svc.removeMember(adminU.id, ws, member.id);
    expect(await roleOf(ws, member.id)).toBeUndefined();
  });

  it("an owner can promote, demote and remove, and the actions are audited", async () => {
    const owner = await user();
    const ws = await workspaceWith(owner.id);
    const m = await addMember(owner.id, ws, "member");
    await svc.changeRole(owner.id, ws, m.id, "owner");
    expect(await roleOf(ws, m.id)).toBe("owner");
    await svc.changeRole(owner.id, ws, m.id, "admin");
    await svc.removeMember(owner.id, ws, m.id);
    const actions = (
      await admin.query<{ action: string }>(
        "select action from audit_log where workspace_id = $1 order by id",
        [ws],
      )
    ).rows.map((r) => r.action);
    expect(actions).toEqual([
      "workspace.create",
      "member.invite",
      "member.join",
      "member.role_change",
      "member.role_change",
      "member.remove",
    ]);
  });

  it("rejects an unknown role and a role change for a user who is not a member", async () => {
    const owner = await user();
    const ws = await workspaceWith(owner.id);
    expect(await code(svc.changeRole(owner.id, ws, owner.id, "superuser"))).toBe("validation");
    expect(await code(svc.changeRole(owner.id, ws, randomUUID(), "viewer"))).toBe("forbidden");
    expect(await code(svc.changeRole(owner.id, ws, "x", "viewer"))).toBe("forbidden");
  });

  it("only the role column can change", async () => {
    const owner = await user();
    const ws = await workspaceWith(owner.id);
    const other = await workspaceWith((await user()).id);
    await expect(
      withMember(app, owner.id, ws, "owner", (c) =>
        c.query("update memberships set workspace_id = $1 where workspace_id = $2", [other, ws]),
      ),
    ).rejects.toMatchObject({ code: "42501" });
  });
});

describe("a workspace keeps an owner", () => {
  it("the only owner cannot leave, be removed or demote themselves", async () => {
    const owner = await user();
    const ws = await workspaceWith(owner.id);
    expect(await code(svc.removeMember(owner.id, ws, owner.id))).toBe("last_owner");
    expect(await code(svc.changeRole(owner.id, ws, owner.id, "admin"))).toBe("last_owner");
    expect(await roleOf(ws, owner.id)).toBe("owner");
  });

  it("with a second owner, one may leave", async () => {
    const owner = await user();
    const ws = await workspaceWith(owner.id);
    const second = await addMember(owner.id, ws, "admin");
    await svc.changeRole(owner.id, ws, second.id, "owner");
    await svc.removeMember(owner.id, ws, owner.id);
    expect(await roleOf(ws, second.id)).toBe("owner");
    expect(await code(svc.removeMember(second.id, ws, second.id))).toBe("last_owner");
  });

  it("two owners demoting each other at the same time never leave zero owners", async () => {
    for (let round = 0; round < 5; round += 1) {
      const o1 = await user();
      const ws = await workspaceWith(o1.id);
      const o2 = await addMember(o1.id, ws, "admin");
      await svc.changeRole(o1.id, ws, o2.id, "owner");
      const results = await Promise.all(
        [
          svc.changeRole(o1.id, ws, o2.id, "viewer"),
          svc.changeRole(o2.id, ws, o1.id, "viewer"),
        ].map(code),
      );
      expect(results.filter((r) => r === "no_error")).toHaveLength(1);
      // The loser is refused either by the last-owner trigger or, when the winner already demoted it,
      // because it no longer has the authority to act. Both keep one owner.
      expect(["last_owner", "forbidden"]).toContain(results.find((r) => r !== "no_error"));
      expect(
        (
          await admin.query(
            "select count(*)::int n from memberships where workspace_id = $1 and role = 'owner'",
            [ws],
          )
        ).rows[0],
      ).toEqual({ n: 1 });
    }
  });

  it("two owners leaving at the same time never leave zero owners", async () => {
    for (let round = 0; round < 5; round += 1) {
      const o1 = await user();
      const ws = await workspaceWith(o1.id);
      const o2 = await addMember(o1.id, ws, "admin");
      await svc.changeRole(o1.id, ws, o2.id, "owner");
      const results = await Promise.all(
        [svc.removeMember(o1.id, ws, o1.id), svc.removeMember(o2.id, ws, o2.id)].map(code),
      );
      expect(results.filter((r) => r === "no_error")).toHaveLength(1);
      expect(
        (
          await admin.query(
            "select count(*)::int n from memberships where workspace_id = $1 and role = 'owner'",
            [ws],
          )
        ).rows[0],
      ).toEqual({ n: 1 });
    }
  });

  it("a member may leave", async () => {
    const owner = await user();
    const ws = await workspaceWith(owner.id);
    const m = await addMember(owner.id, ws, "member");
    await svc.removeMember(m.id, ws, m.id);
    expect(await roleOf(ws, m.id)).toBeUndefined();
    expect(await code(svc.listMembers(m.id, ws))).toBe("forbidden");
  });
});

describe("invites", () => {
  it("stores only the token hash, binds email and role, and the mail carries the token", async () => {
    const owner = await user();
    const ws = await workspaceWith(owner.id);
    const invitee = email("inv");
    const before = mails.length;
    const r = await svc.inviteMember(owner.id, ws, {
      email: ` ${invitee.toUpperCase()} `,
      role: "member",
    });
    expect(r.mailed).toBe(true);
    const mail = mails[before];
    expect(mail).toMatchObject({ to: invitee, role: "member", workspaceName: "Team" });
    const rows = await admin.query(
      "select token_hash, email, role, workspace_id, purpose from email_tokens where id = $1",
      [r.inviteId],
    );
    expect(rows.rows).toEqual([
      {
        token_hash: sha(mail?.token ?? ""),
        email: invitee,
        role: "member",
        workspace_id: ws,
        purpose: "invite",
      },
    ]);
    expect(JSON.stringify(rows.rows)).not.toContain(mail?.token ?? "zzz");
    const list = await svc.listInvites(owner.id, ws);
    expect(list.map((i) => [i.email, i.role])).toEqual([[invitee, "member"]]);
  });

  it("accepting needs the matching verified account; a wrong holder does not burn the token", async () => {
    const owner = await user();
    const ws = await workspaceWith(owner.id);
    const target = email("target");
    const before = mails.length;
    await svc.inviteMember(owner.id, ws, { email: target, role: "member" });
    const token = mails[before]?.token ?? "";
    const stranger = await user();
    expect(await code(svc.acceptInvite(stranger.id, token))).toBe("invalid_invite");
    expect(await roleOf(ws, stranger.id)).toBeUndefined();
    const unverified = await user({ address: target, verified: false });
    expect(await code(svc.acceptInvite(unverified.id, token))).toBe("invalid_invite");
    await admin.query(
      "update users set email_verified_at = now(), is_disabled = true where id = $1",
      [unverified.id],
    );
    expect(await code(svc.acceptInvite(unverified.id, token))).toBe("invalid_invite");
    await admin.query("update users set is_disabled = false where id = $1", [unverified.id]);
    expect(await svc.acceptInvite(unverified.id, token)).toEqual({
      workspaceId: ws,
      role: "member",
    });
    expect(await roleOf(ws, unverified.id)).toBe("member");
  });

  it("is single use: replay fails, also for another user and after leaving", async () => {
    const owner = await user();
    const ws = await workspaceWith(owner.id);
    const target = await user();
    const before = mails.length;
    await svc.inviteMember(owner.id, ws, { email: target.email, role: "viewer" });
    const token = mails[before]?.token ?? "";
    await svc.acceptInvite(target.id, token);
    await svc.removeMember(target.id, ws, target.id);
    expect(await code(svc.acceptInvite(target.id, token))).toBe("invalid_invite");
    expect(await roleOf(ws, target.id)).toBeUndefined();
  });

  it("two parallel accepts of one token give exactly one success", async () => {
    const owner = await user();
    const ws = await workspaceWith(owner.id);
    const target = await user();
    const before = mails.length;
    await svc.inviteMember(owner.id, ws, { email: target.email, role: "member" });
    const token = mails[before]?.token ?? "";
    const results = await Promise.all(
      [1, 2, 3].map(() => code(svc.acceptInvite(target.id, token))),
    );
    expect(results.filter((r) => r === "no_error")).toHaveLength(1);
    expect(
      (
        await admin.query(
          "select count(*)::int n from memberships where workspace_id = $1 and user_id = $2",
          [ws, target.id],
        )
      ).rows[0],
    ).toEqual({ n: 1 });
  });

  it("expired, revoked, replaced, junk and wrong-purpose tokens all fail the same way", async () => {
    const owner = await user();
    const ws = await workspaceWith(owner.id);
    const target = await user();
    const expiring = new WorkspaceService({ pool: app, mailer, config: { inviteTtlSeconds: -60 } });
    let before = mails.length;
    await expiring.inviteMember(owner.id, ws, { email: target.email, role: "member" });
    const expired = mails[before]?.token ?? "";
    expect(await code(svc.acceptInvite(target.id, expired))).toBe("invalid_invite");
    expect(await svc.listInvites(owner.id, ws)).toEqual([]);

    before = mails.length;
    const first = await svc.inviteMember(owner.id, ws, { email: target.email, role: "member" });
    const t1 = mails[before]?.token ?? "";
    await svc.revokeInvite(owner.id, ws, first.inviteId);
    expect(await code(svc.acceptInvite(target.id, t1))).toBe("invalid_invite");

    before = mails.length;
    await svc.inviteMember(owner.id, ws, { email: target.email, role: "member" });
    const t2 = mails[before]?.token ?? "";
    await svc.inviteMember(owner.id, ws, { email: target.email, role: "viewer" });
    const t3 = mails[before + 1]?.token ?? "";
    expect(await code(svc.acceptInvite(target.id, t2))).toBe("invalid_invite");
    expect((await svc.listInvites(owner.id, ws)).length).toBe(1);

    for (const junk of [undefined, null, "", "abc", "a".repeat(43), 5, {}]) {
      expect(await code(svc.acceptInvite(target.id, junk))).toBe("invalid_invite");
    }
    // A verify-email token is not an invite.
    const verifyToken = "v".repeat(43);
    await admin.query(
      "insert into email_tokens (user_id, email, purpose, token_hash, expires_at) values ($1, $2, 'verify_email', $3, now() + interval '1 day')",
      [target.id, target.email, sha(verifyToken)],
    );
    expect(await code(svc.acceptInvite(target.id, verifyToken))).toBe("invalid_invite");
    expect(await svc.acceptInvite(target.id, t3)).toEqual({ workspaceId: ws, role: "viewer" });
  });

  it("the generic token functions cannot be used to mint or consume invites", async () => {
    const owner = await user();
    const ws = await workspaceWith(owner.id);
    const target = await user();
    await expect(
      app.query(
        "select auth_create_email_token($1, $2, 'invite', $3, $4, 'owner', now() + interval '1 day')",
        [null, target.email, sha("mint"), ws],
      ),
    ).rejects.toMatchObject({ code: "42501" });
    const t = "c".repeat(43);
    await svc.inviteMember(owner.id, ws, { email: target.email, role: "member" });
    await admin.query(
      "update email_tokens set token_hash = $1 where workspace_id = $2 and purpose = 'invite' and used_at is null",
      [sha(t), ws],
    );
    const res = await app.query("select * from auth_consume_email_token($1, 'invite')", [sha(t)]);
    expect(res.rowCount).toBe(0);
    expect(
      (await admin.query("select used_at from email_tokens where token_hash = $1", [sha(t)]))
        .rows[0],
    ).toEqual({ used_at: null });
  });

  it("cannot invite as owner, an unknown role, a bad address, or an existing member", async () => {
    const owner = await user();
    const ws = await workspaceWith(owner.id);
    expect(await code(svc.inviteMember(owner.id, ws, { email: email("o"), role: "owner" }))).toBe(
      "validation",
    );
    expect(await code(svc.inviteMember(owner.id, ws, { email: email("o"), role: "root" }))).toBe(
      "validation",
    );
    for (const bad of ["", "nope", "a@b", "a b@c.de", 5, `${"x".repeat(250)}@e.co`]) {
      expect(await code(svc.inviteMember(owner.id, ws, { email: bad, role: "member" }))).toBe(
        "validation",
      );
    }
    const m = await addMember(owner.id, ws, "member");
    expect(await code(svc.inviteMember(owner.id, ws, { email: m.email, role: "admin" }))).toBe(
      "already_member",
    );
  });

  it("accepting an invite never lowers an existing role", async () => {
    const owner = await user();
    const ws = await workspaceWith(owner.id);
    const adminU = await addMember(owner.id, ws, "admin");
    const before = mails.length;
    await admin.query(
      "insert into email_tokens (email, purpose, token_hash, workspace_id, role, expires_at) values ($1, 'invite', $2, $3, 'viewer', now() + interval '1 day')",
      [adminU.email, sha("d".repeat(43)), ws],
    );
    expect(mails.length).toBe(before);
    expect(await svc.acceptInvite(adminU.id, "d".repeat(43))).toEqual({
      workspaceId: ws,
      role: "admin",
    });
    expect(await roleOf(ws, adminU.id)).toBe("admin");
  });

  it("a member's invite for one workspace cannot be used to join another", async () => {
    const o1 = await user();
    const o2 = await user();
    const w1 = await workspaceWith(o1.id);
    const w2 = await workspaceWith(o2.id);
    const target = await user();
    const before = mails.length;
    await svc.inviteMember(o1.id, w1, { email: target.email, role: "viewer" });
    const r = await svc.acceptInvite(target.id, mails[before]?.token ?? "");
    expect(r.workspaceId).toBe(w1);
    expect(await roleOf(w2, target.id)).toBeUndefined();
    expect(await code(svc.revokeInvite(o2.id, w2, randomUUID()))).toBe("forbidden");
  });

  it("an admin cannot revoke an admin invite; an owner can; revoking someone else's workspace invite fails", async () => {
    const owner = await user();
    const ws = await workspaceWith(owner.id);
    const adminU = await addMember(owner.id, ws, "admin");
    const inv = await svc.inviteMember(owner.id, ws, { email: email("ai"), role: "admin" });
    expect(await code(svc.revokeInvite(adminU.id, ws, inv.inviteId))).toBe("forbidden");
    expect(await code(svc.revokeInvite(owner.id, ws, inv.inviteId))).toBe("no_error");
    expect(await code(svc.revokeInvite(owner.id, ws, inv.inviteId))).toBe("forbidden");
    const other = await workspaceWith((await user()).id);
    const inv2 = await svc.inviteMember(owner.id, ws, { email: email("bi"), role: "member" });
    expect(
      await code(
        svc.revokeInvite(
          (
            await admin.query<{ user_id: string }>(
              "select user_id from memberships where workspace_id = $1",
              [other],
            )
          ).rows[0]?.user_id ?? "",
          ws,
          inv2.inviteId,
        ),
      ),
    ).toBe("forbidden");
  });

  it("caps pending invites per workspace", async () => {
    const owner = await user();
    const ws = await workspaceWith(owner.id);
    for (let i = 0; i < 50; i += 1)
      await svc.inviteMember(owner.id, ws, { email: email(`cap${String(i)}`), role: "viewer" });
    expect(
      await code(svc.inviteMember(owner.id, ws, { email: email("cap-over"), role: "viewer" })),
    ).toBe("too_many_invites");
    // Re-inviting an address that is already pending replaces its invite and is still allowed.
    const first = (await svc.listInvites(owner.id, ws))[0]?.email ?? "";
    expect(await code(svc.inviteMember(owner.id, ws, { email: first, role: "viewer" }))).toBe(
      "no_error",
    );
  }, 60_000);

  it("a mail failure keeps the invite and says it was not sent", async () => {
    const owner = await user();
    const ws = await workspaceWith(owner.id);
    mailState.fail = true;
    const r = await svc.inviteMember(owner.id, ws, { email: email("mf"), role: "member" });
    mailState.fail = false;
    expect(r.mailed).toBe(false);
    expect((await svc.listInvites(owner.id, ws)).length).toBe(1);
  });

  it("app_user cannot read or write email_tokens directly", async () => {
    await expect(app.query("select * from email_tokens")).rejects.toMatchObject({ code: "42501" });
    await expect(
      app.query(
        "insert into email_tokens (email, purpose, token_hash, expires_at) values ('a@b.co', 'invite', 'h', now())",
      ),
    ).rejects.toMatchObject({ code: "42501" });
  });
});

describe("members with names", () => {
  it("any member reads names and roles, with no email in the result", async () => {
    const owner = await user();
    await admin.query("update users set display_name = 'Olga' where id = $1", [owner.id]);
    const ws = await workspaceWith(owner.id);
    const viewer = await addMember(owner.id, ws, "viewer");
    const rows = await svc.listMembersNamed(viewer.id, ws);
    expect(rows.map((r) => r.role)).toEqual(["owner", "viewer"]);
    expect(rows.find((r) => r.userId === owner.id)?.displayName).toBe("Olga");
    for (const r of rows)
      expect(Object.keys(r).sort()).toEqual(["displayName", "joinedAt", "role", "userId"]);
    expect(JSON.stringify(rows)).not.toContain("@");
  });

  it("a non-member and a stranger's workspace id get forbidden, same as a missing workspace", async () => {
    const owner = await user();
    const ws = await workspaceWith(owner.id);
    const other = await user();
    expect(await code(svc.listMembersNamed(other.id, ws))).toBe("forbidden");
    expect(await code(svc.listMembersNamed(owner.id, randomUUID()))).toBe("forbidden");
    expect(await code(svc.listMembersNamed(owner.id, "not-a-uuid"))).toBe("forbidden");
  });

  it("the database function itself refuses a caller who is not a member, or has no user", async () => {
    const owner = await user();
    const ws = await workspaceWith(owner.id);
    const other = await user();
    const client = await app.connect();
    try {
      await client.query("begin");
      await client.query("select set_config('app.user_id', $1, true)", [other.id]);
      await expect(
        client.query("select * from workspace_member_names($1)", [ws]),
      ).rejects.toMatchObject({
        code: "42501",
      });
      await client.query("rollback");
      await client.query("begin");
      await expect(
        client.query("select * from workspace_member_names($1)", [ws]),
      ).rejects.toMatchObject({
        code: "42501",
      });
      await client.query("rollback");
    } finally {
      client.release();
    }
  });
});
