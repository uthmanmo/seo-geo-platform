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
import { diffCompletedRun } from "@seo-geo/db/sites";
import { withMember } from "@seo-geo/tenancy";

// US-1.4: the comparison is anchored to the run the customer sees.

let cluster: TestCluster;
let db: TestDatabase;
let pool: pg.Pool;
const ids = { owner: randomUUID(), ws: randomUUID(), site: randomUUID() };

async function completedRun(
  daysAgo: number,
  findings: readonly (readonly [string, string])[],
): Promise<string> {
  return withClient(db.admin, async (c) => {
    const run = await c.query<{ id: string }>(
      `insert into sv_audit_runs (workspace_id, site_id, created_at)
       values ($1, $2, now() - make_interval(days => $3)) returning id`,
      [ids.ws, ids.site, daysAgo],
    );
    const runId = run.rows[0]?.id;
    if (runId === undefined) throw new Error("run");
    await c.query(
      `update sv_audit_runs set status = 'running', started_at = now() - make_interval(days => $2) + interval '1 minute' where id = $1`,
      [runId, daysAgo],
    );
    for (const [url, code] of findings) {
      await c.query(
        "insert into sv_audit_findings (workspace_id, run_id, url, source, code, created_at) values ($1,$2,$3,'html',$4, now() - make_interval(days => $5))",
        [ids.ws, runId, url, code, daysAgo],
      );
    }
    await c.query(
      `update sv_audit_runs set status = 'completed', pages_found = $2, finished_at = now() - make_interval(days => $3) + interval '2 minutes' where id = $1`,
      [runId, findings.length, daysAgo],
    );
    return runId;
  });
}

const diff = (runId: string, siteId = ids.site) =>
  withMember(pool, ids.owner, ids.ws, "viewer", (c) => diffCompletedRun(c, ids.ws, siteId, runId));

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  pool = new pg.Pool({ ...db.user, max: 2 });
  await withClient(db.admin, async (c) => {
    await c.query("insert into users (id, email) values ($1,'o@example.test')", [ids.owner]);
    await c.query(
      "insert into workspaces (id, name, slug, created_by) values ($1,'A','diff-a',$2)",
      [ids.ws, ids.owner],
    );
    await c.query("insert into memberships (workspace_id, user_id, role) values ($1,$2,'owner')", [
      ids.ws,
      ids.owner,
    ]);
    await c.query(
      "insert into sv_sites (id, workspace_id, domain, display_name, created_by, status, verified_at) values ($1,$2,'diff.example.test','Diff',$3,'verified',now())",
      [ids.site, ids.ws, ids.owner],
    );
  });
}, 120_000);
afterAll(async () => {
  await pool.end();
  await db.drop();
  await cluster.stop();
});

describe("diffCompletedRun", () => {
  it("compares the displayed completed run even when a newer result exists", async () => {
    expect(await diff(randomUUID())).toBeNull();
    const previous = await completedRun(8, [
      ["https://diff.example.test/", "title_missing"],
      ["https://diff.example.test/a", "title_missing"],
      ["https://diff.example.test/b", "noindex"],
    ]);
    expect(await diff(previous)).toBeNull();
    const displayed = await completedRun(2, [["https://diff.example.test/", "h1_missing"]]);
    const newer = await completedRun(1, [["https://diff.example.test/", "viewport_missing"]]);
    expect(await diff(displayed)).toMatchObject({
      previousRunId: previous,
      totalBefore: 3,
      totalAfter: 1,
      newCodes: [{ code: "h1_missing", pages: 1 }],
      resolvedCodes: [
        { code: "noindex", pages: 1 },
        { code: "title_missing", pages: 2 },
      ],
    });
    expect(await diff(newer)).toMatchObject({
      previousRunId: displayed,
      newCodes: [{ code: "viewport_missing", pages: 1 }],
    });
    const empty = await completedRun(0, []);
    expect(await diff(empty)).toMatchObject({
      previousRunId: newer,
      totalAfter: 0,
      newCodes: [],
      resolvedCodes: [{ code: "viewport_missing", pages: 1 }],
    });
    expect(await diff(displayed, randomUUID())).toBeNull();
  });

  it("does not use a queued run as the report anchor", async () => {
    const run = await withClient(db.admin, (c) =>
      c.query<{ id: string }>(
        "insert into sv_audit_runs (workspace_id, site_id, status) values ($1,$2,'queued') returning id",
        [ids.ws, ids.site],
      ),
    );
    const id = run.rows[0]?.id;
    if (!id) throw new Error("Expected a fictional queued run");
    expect(await diff(id)).toBeNull();
  });
});
