import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { latestRun, recentRuns, runCreditsCharged, runFindings } from "./sv-audit-read.js";
import {
  createMigratedDatabase,
  inTenant,
  startTestCluster,
  withClient,
  type TestCluster,
  type TestDatabase,
} from "./test-db.js";

// Z3.3: reading runs and findings as app_user, on real PostgreSQL.

let cluster: TestCluster;
let db: TestDatabase;
const ids = {
  owner: randomUUID(),
  ws: randomUUID(),
  ws2: randomUUID(),
  site: randomUUID(),
  run1: randomUUID(),
  run2: randomUUID(),
};

const asWs = <T>(ws: string, fn: (c: import("pg").Client) => Promise<T>) =>
  withClient(db.user, (c) => inTenant(c, { workspaceId: ws, userId: ids.owner }, () => fn(c)));
const asJob = <T>(fn: (c: import("pg").Client) => Promise<T>) =>
  withClient(db.user, (c) => inTenant(c, { workspaceId: ids.ws }, () => fn(c)));

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  await withClient(db.admin, async (c) => {
    await c.query("insert into users (id, email) values ($1,'o@example.test')", [ids.owner]);
    await c.query(
      "insert into workspaces (id, name, slug, created_by) values ($1,'A','read-a',$3), ($2,'B','read-b',$3)",
      [ids.ws, ids.ws2, ids.owner],
    );
    await c.query(
      "insert into memberships (workspace_id, user_id, role) values ($1,$3,'owner'), ($2,$3,'owner')",
      [ids.ws, ids.ws2, ids.owner],
    );
    await c.query(
      "insert into sv_sites (id, workspace_id, domain, display_name, created_by, status, verified_at) values ($1,$2,'a.example.test','A',$3,'verified', now())",
      [ids.site, ids.ws, ids.owner],
    );
  });
}, 120_000);
afterAll(async () => {
  await db.drop();
  await cluster.stop();
});

describe("audit reads", () => {
  it("no run gives null; the newest run is returned", async () => {
    expect(await asWs(ids.ws, (c) => latestRun(c, ids.ws, ids.site))).toBeNull();
    // 0021: one active run per site, so the older run is canceled before the newer one is created.
    await asWs(ids.ws, (c) =>
      c.query(
        "insert into sv_audit_runs (id, workspace_id, site_id, created_at) values ($1,$2,$3,'2026-01-01T00:00:00Z')",
        [ids.run1, ids.ws, ids.site],
      ),
    );
    // Only the job moves a run (the owner's update would match no row).
    await asJob((c) =>
      c.query("update sv_audit_runs set status='canceled', finished_at=now() where id=$1", [
        ids.run1,
      ]),
    );
    await asWs(ids.ws, (c) =>
      c.query(
        "insert into sv_audit_runs (id, workspace_id, site_id, created_at) values ($1,$2,$3,'2026-01-02T00:00:00Z')",
        [ids.run2, ids.ws, ids.site],
      ),
    );
    const run = await asWs(ids.ws, (c) => latestRun(c, ids.ws, ids.site));
    expect(run).toMatchObject({ id: ids.run2, status: "queued", pagesFound: 0, failureCode: null });
  });

  it("findings come back capped with the full total, and never cross workspaces", async () => {
    await asJob(async (c) => {
      await c.query("update sv_audit_runs set status='running', started_at=now() where id=$1", [
        ids.run2,
      ]);
      for (let i = 0; i < 5; i++) {
        await c.query(
          "insert into sv_audit_findings (workspace_id, run_id, url, source, code) values ($1,$2,$3,'html','title_missing')",
          [ids.ws, ids.run2, `https://a.example.test/p${String(i)}`],
        );
      }
    });
    const some = await asWs(ids.ws, (c) => runFindings(c, ids.ws, ids.run2, 3));
    expect(some.rows).toHaveLength(3);
    expect(some.total).toBe(5);
    const other = await asWs(ids.ws2, (c) => runFindings(c, ids.ws2, ids.run2, 10));
    expect(other).toEqual({ rows: [], total: 0 });
    expect(await asWs(ids.ws2, (c) => latestRun(c, ids.ws2, ids.site))).toBeNull();
    await expect(asWs(ids.ws, (c) => runFindings(c, ids.ws, ids.run2, 0))).rejects.toThrow("limit");
  });

  it("recent runs: newest first, limited, and never from another workspace", async () => {
    const all = await asWs(ids.ws, (c) => recentRuns(c, ids.ws, ids.site, 5));
    expect(all.map((r) => r.id)).toEqual([ids.run2, ids.run1]);
    const one = await asWs(ids.ws, (c) => recentRuns(c, ids.ws, ids.site, 1));
    expect(one.map((r) => r.id)).toEqual([ids.run2]);
    expect(await asWs(ids.ws2, (c) => recentRuns(c, ids.ws2, ids.site, 5))).toEqual([]);
    // A silly limit is clamped, not passed to the database as given.
    const clamped = await asWs(ids.ws, (c) => recentRuns(c, ids.ws, ids.site, 100000));
    expect(clamped).toHaveLength(2);
  });
});

describe("credits charged for a run", () => {
  it("reads the commit entry's actual, null without one, and never across workspaces", async () => {
    expect(await asWs(ids.ws, (c) => runCreditsCharged(c, ids.ws, ids.run2))).toBeNull();
    const resv = randomUUID();
    await withClient(db.admin, async (c) => {
      await c.query(
        "insert into credit_reservations (id, workspace_id, amount, status, expires_at) values ($1,$2,10,'committed', now() + interval '1 hour')",
        [resv, ids.ws],
      );
      await c.query(
        "insert into credit_ledger (workspace_id, kind, amount, reservation_id, idempotency_key, meta) values ($1,'commit',0,$2,$3,'{\"actual\":4}')",
        [ids.ws, resv, `audit-run:${ids.run2}:commit`],
      );
    });
    expect(await asWs(ids.ws, (c) => runCreditsCharged(c, ids.ws, ids.run2))).toBe(4);
    expect(await asWs(ids.ws2, (c) => runCreditsCharged(c, ids.ws2, ids.run2))).toBeNull();
    expect(await asWs(ids.ws, (c) => runCreditsCharged(c, ids.ws, ids.run1))).toBeNull();
  });
});
