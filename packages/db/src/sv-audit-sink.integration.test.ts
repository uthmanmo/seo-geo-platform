import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDbAuditSink, loadNextQueuedRun, loadQueuedRun } from "./sv-audit-sink.js";
import {
  createMigratedDatabase,
  inTenant,
  startTestCluster,
  withClient,
  type TestCluster,
  type TestDatabase,
} from "./test-db.js";

// Z2.4: the database side of the audit runner, as the job (app_user, no user id).

let cluster: TestCluster;
let db: TestDatabase;
const ids = {
  owner: randomUUID(),
  ws: randomUUID(),
  site: randomUUID(),
  run: randomUUID(),
  run2: randomUUID(),
  run3: randomUUID(),
  // 0021 allows one active run per site, so each queued run of these tests gets its own site.
  site2: randomUUID(),
  site3: randomUUID(),
  site4: randomUUID(),
};

const asJob = <T>(fn: Parameters<typeof withClient<T>>[1]) =>
  withClient(db.user, (c) => inTenant(c, { workspaceId: ids.ws }, () => fn(c)));

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  await withClient(db.admin, async (c) => {
    await c.query("insert into users (id, email) values ($1,'o@example.test')", [ids.owner]);
    await c.query(
      "insert into workspaces (id, name, slug, created_by) values ($1,'A','sink-a',$2)",
      [ids.ws, ids.owner],
    );
    await c.query("insert into memberships (workspace_id, user_id, role) values ($1,$2,'owner')", [
      ids.ws,
      ids.owner,
    ]);
    await c.query(
      "insert into sv_sites (id, workspace_id, domain, display_name, created_by, status, verified_at) values ($1,$2,'a.example.test','A',$3,'verified', now())",
      [ids.site, ids.ws, ids.owner],
    );
    for (const [id, domain] of [
      [ids.site2, "a2.example.test"],
      [ids.site3, "a3.example.test"],
      [ids.site4, "a4.example.test"],
    ] as const)
      await c.query(
        "insert into sv_sites (id, workspace_id, domain, display_name, created_by, status, verified_at) values ($1,$2,$3,'A',$4,'verified', now())",
        [id, ids.ws, domain, ids.owner],
      );
  });
  await asJob(async (c) => {
    await c.query("insert into sv_audit_runs (id, workspace_id, site_id) values ($1,$2,$3)", [
      ids.run,
      ids.ws,
      ids.site,
    ]);
    await c.query("insert into sv_audit_runs (id, workspace_id, site_id) values ($1,$2,$3)", [
      ids.run2,
      ids.ws,
      ids.site2,
    ]);
    await c.query("insert into sv_audit_runs (id, workspace_id, site_id) values ($1,$2,$3)", [
      ids.run3,
      ids.ws,
      ids.site3,
    ]);
  });
}, 120_000);
afterAll(async () => {
  await db.drop();
  await cluster.stop();
});

describe("createDbAuditSink", () => {
  it("runs a full life: start, many findings (chunked), finish", async () => {
    await asJob(async (c) => {
      const sink = createDbAuditSink(c, { workspaceId: ids.ws, runId: ids.run });
      await sink.progress(90); // Queued runs do not take checkpoints.
      const count = async () =>
        (
          await c.query<{ pages_found: number }>(
            "select pages_found from sv_audit_runs where id=$1",
            [ids.run],
          )
        ).rows[0]?.pages_found;
      expect(await count()).toBe(0);
      await sink.start();
      await sink.progress(10);
      await sink.progress(1); // A stale checkpoint cannot move the counter backwards.
      expect(await count()).toBe(10);
      const many = Array.from({ length: 450 }, (_, i) => ({
        url: `https://a.example.test/p${String(i)}`,
        source: "html" as const,
        code: "title_missing",
        ...(i % 2 === 0 ? { detail: "x".repeat(500) } : {}),
      }));
      await sink.add(many);
      await sink.add([]);
      await sink.finish({ status: "completed", pagesFound: 450 });
      await sink.progress(451); // A finished run is unchanged.
    });
    const r = await asJob((c) =>
      c.query<{
        status: string;
        pages_found: number;
        started_at: Date | null;
        finished_at: Date | null;
        n: string;
      }>(
        "select r.status, r.pages_found, r.started_at, r.finished_at, (select count(*) from sv_audit_findings f where f.run_id = r.id) n from sv_audit_runs r where r.id = $1",
        [ids.run],
      ),
    );
    expect(r.rows[0]).toMatchObject({ status: "completed", pages_found: 450, n: "450" });
    expect(r.rows[0]?.started_at).not.toBeNull();
    expect(r.rows[0]?.finished_at).not.toBeNull();
    const longest = await asJob((c) =>
      c.query<{ m: number }>(
        "select max(length(detail)) m from sv_audit_findings where run_id=$1",
        [ids.run],
      ),
    );
    expect(longest.rows[0]?.m).toBe(200);
  });
  it("a failed run keeps its fixed failure code; a finished run cannot be finished again", async () => {
    await asJob(async (c) => {
      const sink = createDbAuditSink(c, { workspaceId: ids.ws, runId: ids.run2 });
      await sink.start();
      await sink.finish({ status: "failed", pagesFound: 0, failureCode: "robots_unreachable" });
      await sink.finish({ status: "completed", pagesFound: 99 }); // no-op: guarded by status
    });
    const r = await asJob((c) =>
      c.query("select status, pages_found, failure_code from sv_audit_runs where id=$1", [
        ids.run2,
      ]),
    );
    expect(r.rows[0]).toMatchObject({
      status: "failed",
      pages_found: 0,
      failure_code: "robots_unreachable",
    });
  });
  it("adding findings to a finished run is refused by the database", async () => {
    await expect(
      asJob((c) =>
        createDbAuditSink(c, { workspaceId: ids.ws, runId: ids.run }).add([
          { url: "https://a.example.test/", source: "html", code: "x" },
        ]),
      ),
    ).rejects.toMatchObject({ code: "23514" });
  });
  it("as a user (even the owner) the sink cannot write", async () => {
    await expect(
      withClient(db.user, (c) =>
        inTenant(c, { workspaceId: ids.ws, userId: ids.owner }, () =>
          createDbAuditSink(c, { workspaceId: ids.ws, runId: ids.run3 }).add([
            { url: "https://a.example.test/", source: "html", code: "x" },
          ]),
        ),
      ),
    ).rejects.toMatchObject({ code: "42501" });
  });
});

describe("loadNextQueuedRun", () => {
  it("returns the oldest queued run with the site's live status, and nothing once none is queued", async () => {
    const a = randomUUID();
    const b = randomUUID();
    await asJob((c) =>
      c.query(
        "insert into sv_audit_runs (id, workspace_id, site_id, created_at) values ($1,$3,$4,'2026-01-01T00:00:00Z'), ($2,$3,$5,'2026-01-02T00:00:00Z')",
        [a, b, ids.ws, ids.site, ids.site4],
      ),
    );
    // run3 from the earlier tests is still queued and was created later than 2026-01-02: not first.
    const first = await asJob((c) => loadNextQueuedRun(c, ids.ws));
    expect(first).toEqual({ runId: a, domain: "a.example.test", siteVerified: true });
    await withClient(db.admin, (c) =>
      c.query("update sv_sites set status='archived', archived_at=now() where id=$1", [ids.site]),
    );
    const after = await asJob((c) => loadNextQueuedRun(c, ids.ws));
    expect(after).toMatchObject({ runId: a, siteVerified: false });
    await asJob(async (c) => {
      for (const id of [a, b, ids.run3]) {
        await c.query("update sv_audit_runs set status='canceled', finished_at=now() where id=$1", [
          id,
        ]);
      }
    });
    expect(await asJob((c) => loadNextQueuedRun(c, ids.ws))).toBeNull();
  });
  it("never returns another workspace's run", async () => {
    expect(await asJob((c) => loadNextQueuedRun(c, randomUUID()))).toBeNull();
  });
});

describe("loadQueuedRun", () => {
  it("returns exactly the named queued run, and null for unknown, other-workspace or non-queued ids", async () => {
    const q = randomUUID();
    const site = randomUUID();
    await withClient(db.admin, (c) =>
      c.query(
        "insert into sv_sites (id, workspace_id, domain, display_name, created_by, status, verified_at) values ($1,$2,'b.example.test','B',$3,'verified', now())",
        [site, ids.ws, ids.owner],
      ),
    );
    await asJob((c) =>
      c.query("insert into sv_audit_runs (id, workspace_id, site_id) values ($1,$2,$3)", [
        q,
        ids.ws,
        site,
      ]),
    );
    expect(await asJob((c) => loadQueuedRun(c, ids.ws, q))).toMatchObject({ runId: q });
    expect(await asJob((c) => loadQueuedRun(c, ids.ws, randomUUID()))).toBeNull();
    expect(await asJob((c) => loadQueuedRun(c, randomUUID(), q))).toBeNull();
    await asJob((c) =>
      c.query("update sv_audit_runs set status='canceled', finished_at=now() where id=$1", [q]),
    );
    expect(await asJob((c) => loadQueuedRun(c, ids.ws, q))).toBeNull();
  });
});
