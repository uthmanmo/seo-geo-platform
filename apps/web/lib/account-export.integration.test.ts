import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMigratedDatabase,
  startTestCluster,
  withClient,
  type TestCluster,
  type TestDatabase,
} from "@seo-geo/db/test-db";
import { buildAccountExport } from "./account-export";

let cluster: TestCluster;
let db: TestDatabase;
let pool: pg.Pool;
const id = {
  a: randomUUID(),
  b: randomUUID(),
  c: randomUUID(),
  shared: randomUUID(),
  other: randomUUID(),
  siteA: randomUUID(),
  siteB: randomUUID(),
  siteOther: randomUUID(),
  runA: randomUUID(),
  runB: randomUUID(),
};
const account = {
  user: {
    id: id.a,
    email: "a@example.test",
    emailVerifiedAt: null,
    displayName: "A",
    locale: "en" as const,
    numberingSystem: "latn" as const,
  },
  sessions: [],
};

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  pool = new pg.Pool({ ...db.user, max: 3 });
  await withClient(db.admin, async (c) => {
    await c.query(
      "insert into users (id, email, display_name) values ($1,'a@example.test','A'), ($2,'b-secret@example.test','Bee Secret'), ($3,'c@example.test','C')",
      [id.a, id.b, id.c],
    );
    await c.query(
      "insert into workspaces (id, name, slug, created_by) values ($1,'Shared','shared-x',$2), ($3,'Zeta Hidden','other-x',$4)",
      [id.shared, id.a, id.other, id.c],
    );
    await c.query(
      "insert into memberships (workspace_id, user_id, role) values ($1,$2,'owner'), ($1,$3,'member'), ($4,$5,'owner')",
      [id.shared, id.a, id.b, id.other, id.c],
    );
    await c.query(
      `insert into sv_sites (id, workspace_id, domain, display_name, created_by, status, verified_at) values
        ($1,$4,'a-site.example.test','Site of A',$5,'verified',now()), ($2,$4,'b-site.example.test','Site of B',$6,'verified',now()),
        ($3,$7,'c-site.example.test','Site of C',$8,'verified',now())`,
      [id.siteA, id.siteB, id.siteOther, id.shared, id.a, id.b, id.other, id.c],
    );
    await c.query(
      `insert into sv_audit_runs (id, workspace_id, site_id, requested_by) values ($1,$3,$4,$5), ($2,$3,$6,$7)`,
      [id.runA, id.runB, id.shared, id.siteA, id.a, id.siteB, id.b],
    );
    await c.query(
      `insert into audit_log (workspace_id, actor_user_id, action) values
        ($1,$2,'site.add'), ($1,$3,'secret.b.action'), ($4,$5,'other.ws.action')`,
      [id.shared, id.a, id.b, id.other, id.c],
    );
  });
}, 120_000);
afterAll(async () => {
  await pool.end();
  await cluster.stop();
});

describe("account export: workspace part", () => {
  it("has only the user's own memberships, sites, runs and events", async () => {
    const file = await buildAccountExport(pool, id.a, account);
    expect(file.workspaces).toHaveLength(1);
    const w = file.workspaces[0];
    expect(w?.slug).toBe("shared-x");
    expect(w?.role).toBe("owner");
    expect(w?.sitesAdded.map((s) => s.domain)).toEqual(["a-site.example.test"]);
    expect(w?.auditRunsStarted.map((r) => r.id)).toEqual([id.runA]);
    expect(w?.auditEvents.map((e) => e.action)).toEqual(["site.add"]);
  });

  it("leaks nothing of another member or another workspace", async () => {
    const text = JSON.stringify(await buildAccountExport(pool, id.a, account));
    for (const secret of [
      id.b,
      id.c,
      id.other,
      id.siteB,
      id.siteOther,
      id.runB,
      "b-secret@example.test",
      "Bee Secret",
      "Site of B",
      "Site of C",
      "secret.b.action",
      "other.ws.action",
      "Zeta Hidden",
    ]) {
      expect(text).not.toContain(secret);
    }
  });

  it("a plain member gets their own slice, not the owner's", async () => {
    const file = await buildAccountExport(pool, id.b, {
      ...account,
      user: { ...account.user, id: id.b },
    });
    const w = file.workspaces[0];
    expect(w?.role).toBe("member");
    expect(w?.sitesAdded.map((s) => s.domain)).toEqual(["b-site.example.test"]);
    expect(JSON.stringify(file)).not.toContain("Site of A");
  });

  it("writes one audit row per workspace for the export and changes nothing else", async () => {
    const before = await withClient(db.admin, async (c) => {
      const r = await c.query("select count(*)::int as n from sv_sites");
      return (r.rows[0] as { n: number }).n;
    });
    await buildAccountExport(pool, id.a, account);
    const after = await withClient(db.admin, async (c) => {
      const r = await c.query(
        "select (select count(*)::int from sv_sites) as sites, (select count(*)::int from audit_log where action = 'account.export' and actor_user_id = $1) as rows",
        [id.a],
      );
      return r.rows[0] as { sites: number; rows: number };
    });
    expect(after.sites).toBe(before);
    expect(after.rows).toBeGreaterThanOrEqual(1);
  });

  it("a user with no workspace gets an empty list", async () => {
    const lonely = randomUUID();
    await withClient(db.admin, (c) =>
      c.query("insert into users (id, email) values ($1,'lonely@example.test')", [lonely]),
    );
    const file = await buildAccountExport(pool, lonely, account);
    expect(file.workspaces).toEqual([]);
  });
});
