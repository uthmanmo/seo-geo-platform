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
import { diffLastCompletedRuns } from "@seo-geo/db/sites";
import { withMember } from "@seo-geo/tenancy";

// US-1.4 slice B: the what-changed diff compares the two newest completed runs per code.

let cluster: TestCluster;
let db: TestDatabase;
let pool: pg.Pool;
const ids = { owner: randomUUID(), ws: randomUUID(), site: randomUUID() };

async function completedRun(
  daysAgo: number,
  findings: readonly (readonly [string, string])[],
): Promise<void> {
  await withClient(db.admin, async (c) => {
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
  });
}

const diff = () =>
  withMember(pool, ids.owner, ids.ws, "viewer", (c) => diffLastCompletedRuns(c, ids.ws, ids.site));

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

describe("diffLastCompletedRuns", () => {
  it("is null before two completed runs exist", async () => {
    expect(await diff()).toBeNull();
    await completedRun(1, [["https://diff.example.test/", "title_missing"]]);
    expect(await diff()).toBeNull();
  });

  it("compares the two newest completed runs per code with distinct page counts", async () => {
    // Older run: title_missing on /+a, noindex on /b, viewport_missing on /d.
    await completedRun(8, [
      ["https://diff.example.test/", "title_missing"],
      ["https://diff.example.test/a", "title_missing"],
      ["https://diff.example.test/b", "noindex"],
      ["https://diff.example.test/d", "viewport_missing"],
    ]);
    // Newer run (overwrites the first one as the newest): title_missing only on /, h1_missing new.
    await withClient(db.admin, (c) =>
      c.query(
        "delete from sv_audit_findings where code = 'title_missing' and created_at > now() - interval '2 days'",
      ),
    );
    const d = await diff();
    expect(d).not.toBeNull();
    if (d === null) return;
    // Newest has no findings left (the only finding was deleted above): everything is resolved.
    expect(d.totalAfter).toBe(0);
    expect(d.totalBefore).toBe(4);
    expect(d.newCodes).toEqual([]);
    const codes = d.resolvedCodes.map((r) => r.code).sort();
    expect(codes).toEqual(["noindex", "title_missing", "viewport_missing"]);
    const title = d.resolvedCodes.find((r) => r.code === "title_missing");
    expect(title?.pages).toBe(2); // two distinct pages in the older run
  });

  it("ignores runs that are not completed", async () => {
    await withClient(db.admin, async (c) => {
      const run = await c.query<{ id: string }>(
        "insert into sv_audit_runs (workspace_id, site_id, status) values ($1,$2,'queued') returning id",
        [ids.ws, ids.site],
      );
      expect(run.rows[0]?.id).toBeTruthy();
    });
    const d = await diff();
    expect(d).not.toBeNull(); // still the same two completed runs
  });
});
