import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listQueuedRunsForDispatch } from "@seo-geo/db";
import {
  createMigratedDatabase,
  startTestCluster,
  type TestCluster,
  type TestDatabase,
} from "@seo-geo/db/test-db";
import { createBoss, installQueues } from "./boss.js";
import { dispatchQueuedRuns, enqueueAuditRun } from "./handlers.js";
import { AUDIT_QUEUE, DISPATCH_QUEUE } from "./queues.js";

// P1-01B on a real PostgreSQL and a real pg-boss: one job per run, and a reconciler that finds
// queued runs without a job (a send that failed after the run was created).

let cluster: TestCluster;
let db: TestDatabase;
const ids = {
  owner: randomUUID(),
  wsA: randomUUID(),
  wsB: randomUUID(),
  siteA1: randomUUID(),
  siteA2: randomUUID(),
  siteB: randomUUID(),
  runA1: randomUUID(),
  runA2: randomUUID(),
  runB: randomUUID(),
};

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  await installQueues(db.owner, "app_user", [AUDIT_QUEUE, DISPATCH_QUEUE]);
  const admin = new pg.Client(db.admin);
  await admin.connect();
  try {
    await admin.query("insert into users (id, email) values ($1,'o@example.test')", [ids.owner]);
    await admin.query(
      "insert into workspaces (id, name, slug, created_by) values ($1,'A','disp-a',$3), ($2,'B','disp-b',$3)",
      [ids.wsA, ids.wsB, ids.owner],
    );
    await admin.query(
      `insert into sv_sites (id, workspace_id, domain, display_name, created_by, status, verified_at) values
       ($1,$4,'a1.example.test','A',$5,'verified', now()),
       ($2,$4,'a2.example.test','A',$5,'verified', now()),
       ($3,$6,'b.example.test','B',$5,'verified', now())`,
      [ids.siteA1, ids.siteA2, ids.siteB, ids.wsA, ids.owner, ids.wsB],
    );
    await admin.query(
      `insert into sv_audit_runs (id, workspace_id, site_id, created_at) values
       ($1,$4,$5,now() - interval '10 minutes'), ($2,$4,$6,now() - interval '5 minutes'), ($3,$7,$8,now() - interval '1 minute')`,
      [ids.runA1, ids.runA2, ids.runB, ids.wsA, ids.siteA1, ids.siteA2, ids.wsB, ids.siteB],
    );
  } finally {
    await admin.end();
  }
}, 120_000);
afterAll(async () => {
  await db.drop();
  await cluster.stop();
});

const asApp = async <T>(fn: (c: pg.Client) => Promise<T>): Promise<T> => {
  const c = new pg.Client(db.user);
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
};

describe("enqueueAuditRun", () => {
  it("sending the same run twice makes one job (singletonKey = run id)", async () => {
    const boss = createBoss(db.user, { supervise: false });
    boss.on("error", () => undefined);
    await boss.start();
    try {
      const data = { workspaceId: ids.wsA, runId: ids.runA1 };
      const first = await enqueueAuditRun(boss, data);
      const second = await enqueueAuditRun(boss, data);
      expect(first).not.toBeNull();
      expect(second).toBeNull();
      const jobs = await boss.findJobs(AUDIT_QUEUE.name, {});
      expect(jobs.filter((j) => (j.data as { runId: string }).runId === ids.runA1)).toHaveLength(1);
    } finally {
      await boss.stop({ graceful: false, close: true });
    }
  }, 60_000);
});

describe("listQueuedRunsForDispatch", () => {
  it("returns ids of queued runs across workspaces, oldest first, respecting age and limit", async () => {
    const all = await asApp((c) => listQueuedRunsForDispatch(c, 0, 10));
    expect(all.map((r) => r.runId)).toEqual([ids.runA1, ids.runA2, ids.runB]);
    expect(Object.keys(all[0] ?? {}).sort()).toEqual(["runId", "workspaceId"]);
    const old = await asApp((c) => listQueuedRunsForDispatch(c, 240, 10));
    expect(old.map((r) => r.runId)).toEqual([ids.runA1, ids.runA2]);
    expect(await asApp((c) => listQueuedRunsForDispatch(c, 0, 1))).toHaveLength(1);
  });
  it("a plain app_user session still cannot read the table without a workspace", async () => {
    const rows = await asApp((c) => c.query("select id from sv_audit_runs"));
    expect(rows.rows).toHaveLength(0);
  });
  it("the function is a fixed-path definer with EXECUTE for app_user only", async () => {
    const admin = new pg.Client(db.admin);
    await admin.connect();
    const r = await admin.query<{ acl: string; secdef: boolean; cfg: string[] }>(
      "select proacl::text acl, prosecdef secdef, proconfig cfg from pg_proc where proname='sv_audit_runs_to_dispatch'",
    );
    await admin.end();
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]?.secdef).toBe(true);
    expect(r.rows[0]?.cfg).toEqual(["search_path=pg_catalog, public"]);
    expect(r.rows[0]?.acl).toContain("app_user=X/");
    expect(r.rows[0]?.acl).not.toMatch(/(^\{|,)=X\//); // no PUBLIC grant
  });
  it("does not list a run that is no longer queued", async () => {
    const admin = new pg.Client(db.admin);
    await admin.connect();
    await admin.query("update sv_audit_runs set status='canceled', finished_at=now() where id=$1", [
      ids.runB,
    ]);
    await admin.end();
    const rows = await asApp((c) => listQueuedRunsForDispatch(c, 0, 10));
    expect(rows.map((r) => r.runId)).not.toContain(ids.runB);
  });
});

describe("dispatchQueuedRuns (reconciliation)", () => {
  it("a send that failed is retried on the next pass, and nothing is sent twice", async () => {
    const boss = createBoss(db.user, { supervise: false });
    boss.on("error", () => undefined);
    await boss.start();
    try {
      const list = (age: number, limit: number) =>
        asApp((c) => listQueuedRunsForDispatch(c, age, limit));
      // runA1 already has a job from the first test. runA2 has none: the send fails once.
      let failNext = true;
      const flaky = {
        send: (name: string, data: object, options: object) => {
          if ((data as { runId: string }).runId === ids.runA2 && failNext) {
            failNext = false;
            return Promise.reject(new Error("connection reset"));
          }
          return boss.send(name, data, options);
        },
      } as unknown as Parameters<typeof dispatchQueuedRuns>[0];
      const one = await dispatchQueuedRuns(flaky, { minAgeSeconds: 0, limit: 10, list });
      expect(one).toEqual({ sent: 0, duplicates: 1, failed: 1 });
      const two = await dispatchQueuedRuns(flaky, { minAgeSeconds: 0, limit: 10, list });
      expect(two).toEqual({ sent: 1, duplicates: 1, failed: 0 });
      const three = await dispatchQueuedRuns(flaky, { minAgeSeconds: 0, limit: 10, list });
      expect(three).toEqual({ sent: 0, duplicates: 2, failed: 0 });
      const jobs = await boss.findJobs(AUDIT_QUEUE.name, {});
      expect(jobs).toHaveLength(2);
    } finally {
      await boss.stop({ graceful: false, close: true });
    }
  }, 60_000);
  it("skips malformed candidates without sending them", async () => {
    const sent: unknown[] = [];
    const out = await dispatchQueuedRuns(
      { send: (_n: string, d: unknown) => (sent.push(d), Promise.resolve("id")) } as never,
      {
        minAgeSeconds: 0,
        limit: 5,
        list: () => Promise.resolve([{ workspaceId: "x", runId: "y" }]),
      },
    );
    expect(out).toEqual({ sent: 0, duplicates: 0, failed: 1 });
    expect(sent).toEqual([]);
  });
});

describe("the web app has no way to send or read jobs", () => {
  it("no web source imports the job client or the dispatch functions", () => {
    const root = join(import.meta.dirname, "../../../apps/web");
    const hits: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        if (name === "node_modules" || name === ".next") continue;
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(name) && !name.includes(".test.")) {
          const text = readFileSync(p, "utf8");
          if (/createBoss|enqueueAuditRun|dispatchQueuedRuns|from "pg-boss"/.test(text))
            hits.push(p);
        }
      }
    };
    for (const sub of ["app", "lib", "components"]) {
      try {
        walk(join(root, sub));
      } catch {
        /* folder absent */
      }
    }
    expect(hits).toEqual([]);
  });
});
