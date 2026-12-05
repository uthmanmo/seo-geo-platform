import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMigratedDatabase,
  inTenant,
  startTestCluster,
  withClient,
  type TestCluster,
  type TestDatabase,
} from "./test-db.js";

// Z0.1: sv_sites and sv_site_verifications. Negative tests as app_user: tenant isolation, roles,
// no delete, no column tampering, domain rules, one verified owner per domain, archived is final.

let cluster: TestCluster;
let db: TestDatabase;

const ids = {
  owner: randomUUID(),
  admin: randomUUID(),
  member: randomUUID(),
  viewer: randomUUID(),
  ownerB: randomUUID(),
  wsA: randomUUID(),
  wsB: randomUUID(),
};
const token = (): string => randomBytes(32).toString("base64url");

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  await withClient(db.admin, async (c) => {
    await c.query(
      `insert into users (id, email) values
        ($1,'owner@example.test'), ($2,'admin@example.test'), ($3,'member@example.test'),
        ($4,'viewer@example.test'), ($5,'ownerb@example.test')`,
      [ids.owner, ids.admin, ids.member, ids.viewer, ids.ownerB],
    );
    await c.query(
      "insert into workspaces (id, name, slug, created_by) values ($1,'A','sv-a',$3), ($2,'B','sv-b',$4)",
      [ids.wsA, ids.wsB, ids.owner, ids.ownerB],
    );
    await c.query(
      `insert into memberships (workspace_id, user_id, role) values
        ($1,$3,'owner'), ($1,$4,'admin'), ($1,$5,'member'), ($1,$6,'viewer'), ($2,$7,'owner')`,
      [ids.wsA, ids.wsB, ids.owner, ids.admin, ids.member, ids.viewer, ids.ownerB],
    );
  });
}, 120_000);
afterAll(async () => {
  await db.drop();
  await cluster.stop();
});

async function code(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return "ok";
  } catch (error) {
    return (error as { code?: string }).code ?? "error";
  }
}

interface Who {
  ws: string;
  user?: string;
}
const run = <T>(who: Who, fn: (c: import("pg").Client) => Promise<T>): Promise<T> =>
  withClient(db.user, (c) =>
    inTenant(
      c,
      who.user === undefined ? { workspaceId: who.ws } : { workspaceId: who.ws, userId: who.user },
      () => fn(c),
    ),
  );

const addSite = (who: Who, domain: string, createdBy = ids.owner) =>
  run(who, (c) =>
    c.query<{ id: string }>(
      "insert into sv_sites (workspace_id, domain, display_name, created_by) values ($1,$2,'Site',$3) returning id",
      [who.ws, domain, createdBy],
    ),
  );

const A = (user: string): Who => ({ ws: ids.wsA, user });

describe("sv_sites: roles and tenant isolation", () => {
  it("owner and admin can add a site, member and viewer cannot", async () => {
    expect((await addSite(A(ids.owner), "owner-added.example")).rowCount).toBe(1);
    expect((await addSite(A(ids.admin), "admin-added.example")).rowCount).toBe(1);
    expect(await code(addSite(A(ids.member), "member-added.example"))).toBe("42501");
    expect(await code(addSite(A(ids.viewer), "viewer-added.example"))).toBe("42501");
  });

  it("every member can read, another workspace sees nothing, no context sees nothing", async () => {
    for (const u of [ids.owner, ids.member, ids.viewer]) {
      const r = await run(A(u), (c) => c.query("select domain from sv_sites"));
      expect(r.rowCount).toBeGreaterThanOrEqual(2);
    }
    const other = await run({ ws: ids.wsB, user: ids.ownerB }, (c) =>
      c.query("select * from sv_sites"),
    );
    expect(other.rowCount).toBe(0);
    const none = await withClient(db.user, (c) => c.query("select * from sv_sites"));
    expect(none.rowCount).toBe(0);
  });

  it("cannot insert a row for another workspace", async () => {
    const r = run(A(ids.owner), (c) =>
      c.query(
        "insert into sv_sites (workspace_id, domain, display_name, created_by) values ($1,'cross.example','x',$2)",
        [ids.wsB, ids.owner],
      ),
    );
    expect(await code(r)).toBe("42501");
  });

  it("another workspace's owner cannot update or archive a site", async () => {
    const id = (await addSite(A(ids.owner), "victim.example")).rows[0]?.id;
    const r = await run({ ws: ids.wsB, user: ids.ownerB }, (c) =>
      c.query("update sv_sites set display_name = 'hacked' where id = $1", [id]),
    );
    expect(r.rowCount).toBe(0);
  });

  it("a member cannot rename or archive, an admin can", async () => {
    const id = (await addSite(A(ids.owner), "rename.example")).rows[0]?.id;
    const asMember = await run(A(ids.member), (c) =>
      c.query("update sv_sites set display_name = 'x' where id = $1", [id]),
    );
    expect(asMember.rowCount).toBe(0);
    const asAdmin = await run(A(ids.admin), (c) =>
      c.query("update sv_sites set display_name = 'Renamed' where id = $1", [id]),
    );
    expect(asAdmin.rowCount).toBe(1);
  });

  it("a background job with a workspace and no user can write", async () => {
    const r = await run({ ws: ids.wsA }, (c) =>
      c.query(
        "insert into sv_sites (workspace_id, domain, display_name, created_by) values ($1,'job.example','Job',$2)",
        [ids.wsA, ids.owner],
      ),
    );
    expect(r.rowCount).toBe(1);
  });
});

describe("sv_sites: grants and constraints", () => {
  it("app_user cannot delete, truncate, or change domain, workspace or creator", async () => {
    const id = (await addSite(A(ids.owner), "grants.example")).rows[0]?.id;
    expect(
      await code(run(A(ids.owner), (c) => c.query("delete from sv_sites where id = $1", [id]))),
    ).toBe("42501");
    for (const set of [
      "domain = 'other.example'",
      `workspace_id = '${ids.wsB}'`,
      `created_by = '${ids.admin}'`,
    ]) {
      expect(
        await code(
          run(A(ids.owner), (c) => c.query(`update sv_sites set ${set} where id = $1`, [id])),
        ),
      ).toBe("42501");
    }
    expect(await code(withClient(db.user, (c) => c.query("truncate sv_sites")))).toBe("42501");
  });

  it("rejects a domain that is a URL, has a port or path, has no dot, or is empty", async () => {
    for (const bad of [
      "https://bad.example",
      "bad.example:8080",
      "bad.example/path",
      "nodot",
      "",
      "-bad.example",
      "bad..example",
      "a b.example",
    ]) {
      expect(await code(addSite(A(ids.owner), bad)), bad).toBe("23514");
    }
  });

  it("one live row per domain in a workspace, case-insensitive; an archived row frees the name", async () => {
    const first = (await addSite(A(ids.owner), "Dup.Example")).rows[0]?.id;
    expect(await code(addSite(A(ids.owner), "dup.example"))).toBe("23505");
    await run(A(ids.owner), (c) =>
      c.query("update sv_sites set status = 'archived', archived_at = now() where id = $1", [
        first,
      ]),
    );
    expect((await addSite(A(ids.owner), "dup.example")).rowCount).toBe(1);
  });

  it("verified needs verified_at, archived needs archived_at, and archived cannot be restored", async () => {
    const id = (await addSite(A(ids.owner), "state.example")).rows[0]?.id;
    expect(
      await code(
        run(A(ids.owner), (c) =>
          c.query("update sv_sites set status = 'verified' where id = $1", [id]),
        ),
      ),
    ).toBe("23514");
    expect(
      await code(
        run(A(ids.owner), (c) =>
          c.query("update sv_sites set status = 'archived' where id = $1", [id]),
        ),
      ),
    ).toBe("23514");
    await run(A(ids.owner), (c) =>
      c.query("update sv_sites set status = 'archived', archived_at = now() where id = $1", [id]),
    );
    expect(
      await code(
        run(A(ids.owner), (c) =>
          c.query("update sv_sites set status = 'pending', archived_at = null where id = $1", [id]),
        ),
      ),
    ).toBe("23514");
  });

  it("two workspaces cannot both verify the same domain", async () => {
    const a = (await addSite(A(ids.owner), "shared.example")).rows[0]?.id;
    const b = (await addSite({ ws: ids.wsB, user: ids.ownerB }, "shared.example", ids.ownerB))
      .rows[0]?.id;
    await run(A(ids.owner), (c) =>
      c.query("update sv_sites set status = 'verified', verified_at = now() where id = $1", [a]),
    );
    const second = run({ ws: ids.wsB, user: ids.ownerB }, (c) =>
      c.query("update sv_sites set status = 'verified', verified_at = now() where id = $1", [b]),
    );
    expect(await code(second)).toBe("23505");
  });

  it("touches updated_at on update", async () => {
    const id = (await addSite(A(ids.owner), "touch.example")).rows[0]?.id;
    const before = await run(A(ids.owner), (c) =>
      c.query<{ u: Date }>("select updated_at as u from sv_sites where id = $1", [id]),
    );
    await new Promise((r) => setTimeout(r, 20));
    await run(A(ids.owner), (c) =>
      c.query("update sv_sites set display_name = 'T2' where id = $1", [id]),
    );
    const after = await run(A(ids.owner), (c) =>
      c.query<{ u: Date }>("select updated_at as u from sv_sites where id = $1", [id]),
    );
    expect(after.rows[0]?.u.getTime()).toBeGreaterThan(before.rows[0]?.u.getTime() ?? Infinity);
  });
});

describe("sv_site_verifications", () => {
  const addVerification = (
    who: Who,
    siteId: string | undefined,
    workspace = who.ws,
    tok = token(),
  ) =>
    run(who, (c) =>
      c.query<{ id: string }>(
        "insert into sv_site_verifications (workspace_id, site_id, method, token, expires_at) values ($1,$2,'dns_txt',$3, now() + interval '7 days') returning id",
        [workspace, siteId, tok],
      ),
    );

  it("an admin adds a challenge for a site of the same workspace; a member cannot", async () => {
    const site = (await addSite(A(ids.owner), "verify.example")).rows[0]?.id;
    expect((await addVerification(A(ids.admin), site)).rowCount).toBe(1);
    expect(await code(addVerification(A(ids.member), site))).toBe("42501");
  });

  it("cannot attach a challenge to another workspace's site, even with that workspace's id", async () => {
    const siteB = (await addSite({ ws: ids.wsB, user: ids.ownerB }, "other-ws.example", ids.ownerB))
      .rows[0]?.id;
    // wrong workspace id for the site: the composite foreign key refuses it
    expect(await code(addVerification(A(ids.owner), siteB))).toBe("23503");
    // right workspace id but the wrong tenant context: row-level security refuses it
    expect(await code(addVerification(A(ids.owner), siteB, ids.wsB))).toBe("42501");
  });

  it("rejects a malformed token, an unknown method, and verified without verified_at", async () => {
    const site = (await addSite(A(ids.owner), "tokens.example")).rows[0]?.id;
    expect(await code(addVerification(A(ids.owner), site, ids.wsA, "short"))).toBe("23514");
    expect(
      await code(
        run(A(ids.owner), (c) =>
          c.query(
            "insert into sv_site_verifications (workspace_id, site_id, method, token, expires_at) values ($1,$2,'carrier_pigeon',$3, now())",
            [ids.wsA, site, token()],
          ),
        ),
      ),
    ).toBe("23514");
    const v = (await addVerification(A(ids.owner), site)).rows[0]?.id;
    expect(
      await code(
        run(A(ids.owner), (c) =>
          c.query("update sv_site_verifications set status = 'verified' where id = $1", [v]),
        ),
      ),
    ).toBe("23514");
  });

  it("cannot delete, and cannot change the token, site or method", async () => {
    const site = (await addSite(A(ids.owner), "immutable.example")).rows[0]?.id;
    const v = (await addVerification(A(ids.owner), site)).rows[0]?.id;
    expect(
      await code(
        run(A(ids.owner), (c) => c.query("delete from sv_site_verifications where id = $1", [v])),
      ),
    ).toBe("42501");
    for (const set of [
      `token = '${token()}'`,
      `site_id = '${randomUUID()}'`,
      "method = 'meta_tag'",
    ]) {
      expect(
        await code(
          run(A(ids.owner), (c) =>
            c.query(`update sv_site_verifications set ${set} where id = $1`, [v]),
          ),
        ),
      ).toBe("42501");
    }
  });

  it("another workspace cannot read the challenge", async () => {
    const r = await run({ ws: ids.wsB, user: ids.ownerB }, (c) =>
      c.query("select * from sv_site_verifications"),
    );
    expect(r.rowCount).toBe(0);
  });
});
