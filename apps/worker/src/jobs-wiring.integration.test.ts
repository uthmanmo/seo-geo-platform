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
import {
  createBoss,
  installQueues,
  DISPATCH_QUEUE,
  REAPER_QUEUE,
  RETENTION_QUEUE,
} from "@seo-geo/jobs";
import { buildJobsConfigs, readJobsSettings } from "./jobs-config.js";
import { startWorker } from "./worker.js";

// P1-W1: dispatch and reaper through the worker's wiring on a real PostgreSQL, as the runtime role.

let cluster: TestCluster;
let db: TestDatabase;
const ids = { owner: randomUUID(), ws: randomUUID(), site: randomUUID() };

async function newRun(status: "queued" | "running", ageSeconds: number): Promise<string> {
  const id = randomUUID();
  await withClient(db.admin, async (c) => {
    await c.query(
      "update sv_audit_runs set status='canceled', finished_at=now() where site_id=$1 and status in ('queued','running')",
      [ids.site],
    );
    await c.query(
      "insert into sv_audit_runs (id, workspace_id, site_id, created_at) values ($1,$2,$3, now() - make_interval(secs => $4))",
      [id, ids.ws, ids.site, ageSeconds],
    );
    if (status === "running") {
      await c.query(
        "update sv_audit_runs set status='running', started_at = now() - make_interval(secs => $2) where id=$1",
        [id, ageSeconds],
      );
    }
  });
  return id;
}

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  await installQueues(db.owner, "app_user");
  await withClient(db.admin, async (c) => {
    await c.query("insert into users (id, email) values ($1,'o@example.test')", [ids.owner]);
    await c.query(
      "insert into workspaces (id, name, slug, created_by) values ($1,'A','jobs-w1',$2)",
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
  });
}, 120_000);
afterAll(async () => {
  await db.drop();
  await cluster.stop();
});

describe("worker wiring for dispatch and reaper", () => {
  it("dispatch lists an old queued run and skips a young one, through the runtime role", async () => {
    const pool = new pg.Pool({ ...db.user, max: 2 });
    try {
      const cfg = buildJobsConfigs(
        pool,
        readJobsSettings({
          AUDIT_DISPATCH_CRON: "* * * * *",
          AUDIT_DISPATCH_MIN_AGE_SECONDS: "60",
          AUDIT_DISPATCH_LIMIT: "10",
        }),
      );
      const old = await newRun("queued", 600);
      expect((await cfg.dispatch?.list(60, 10))?.map((r) => r.runId)).toContain(old);
      const young = await newRun("queued", 1);
      const listed = (await cfg.dispatch?.list(60, 10))?.map((r) => r.runId) ?? [];
      expect(listed).not.toContain(young);
    } finally {
      await pool.end();
    }
  }, 60_000);

  it("reaper closes a run that started long ago and leaves a young running run", async () => {
    const pool = new pg.Pool({ ...db.user, max: 2 });
    try {
      const cfg = buildJobsConfigs(
        pool,
        readJobsSettings({
          AUDIT_REAPER_CRON: "*/10 * * * *",
          AUDIT_REAPER_MARGIN_SECONDS: "0",
          AUDIT_REAPER_LIMIT: "10",
        }),
      );
      const young = await newRun("running", 5);
      expect(await cfg.reaper?.reap(3000, 10)).toBe(0);
      const old = await newRun("running", 100_000);
      expect(await cfg.reaper?.reap(3000, 10)).toBe(1);
      const rows = await withClient(db.admin, async (c) => {
        const r = await c.query(
          "select id, status::text as s from sv_audit_runs where id = any($1)",
          [[young, old]],
        );
        return r.rows as { id: string; s: string }[];
      });
      expect(rows.find((r) => r.id === old)?.s).toBe("failed");
    } finally {
      await pool.end();
    }
  }, 60_000);

  it("retention marks an old finished run through the runtime role and deletes nothing", async () => {
    const pool = new pg.Pool({ ...db.user, max: 2 });
    try {
      const cfg = buildJobsConfigs(
        pool,
        readJobsSettings({
          AUDIT_RETENTION_CRON: "0 3 * * *",
          AUDIT_RETENTION_AGE_DAYS: "90",
          AUDIT_RETENTION_LIMIT: "10",
        }),
      );
      const old = await newRun("running", 200 * 86400);
      await withClient(db.admin, (c) =>
        c.query(
          "update sv_audit_runs set status='completed', finished_at = now() - interval '100 days' where id=$1",
          [old],
        ),
      );
      const young = await newRun("running", 10 * 86400);
      await withClient(db.admin, (c) =>
        c.query(
          "update sv_audit_runs set status='completed', finished_at = now() - interval '5 days' where id=$1",
          [young],
        ),
      );
      const before = await withClient(db.admin, async (c) =>
        Number(
          (await c.query<{ n: string }>("select count(*) as n from sv_audit_runs")).rows[0]?.n,
        ),
      );
      expect(await cfg.retention?.mark(90, 10)).toBeGreaterThanOrEqual(1);
      const after = await withClient(db.admin, async (c) => {
        const n = Number(
          (await c.query<{ n: string }>("select count(*) as n from sv_audit_runs")).rows[0]?.n,
        );
        const m = await c.query(
          "select run_id from sv_audit_retention_marks where run_id = any($1)",
          [[old, young]],
        );
        return { n, marked: m.rows.map((r) => (r as { run_id: string }).run_id) };
      });
      expect(after.n).toBe(before);
      expect(after.marked).toContain(old);
      expect(after.marked).not.toContain(young);
    } finally {
      await pool.end();
    }
  }, 60_000);

  it("the worker schedules both jobs only when configured, and neither by default", async () => {
    const reader = createBoss(db.user, { supervise: false });
    reader.on("error", () => undefined);
    await reader.start();
    try {
      const names = async (): Promise<string[]> => (await reader.getSchedules()).map((s) => s.name);
      const none = await startWorker(db.user);
      await none.stop();
      expect(await names()).not.toContain(DISPATCH_QUEUE.name);
      expect(await names()).not.toContain(REAPER_QUEUE.name);
      expect(await names()).not.toContain(RETENTION_QUEUE.name);
      const on = await startWorker(db.user, {
        env: {
          AUDIT_DISPATCH_CRON: "*/5 * * * *",
          AUDIT_DISPATCH_MIN_AGE_SECONDS: "60",
          AUDIT_DISPATCH_LIMIT: "10",
          AUDIT_REAPER_CRON: "*/10 * * * *",
          AUDIT_REAPER_MARGIN_SECONDS: "300",
          AUDIT_REAPER_LIMIT: "10",
          AUDIT_RETENTION_CRON: "0 3 * * *",
          AUDIT_RETENTION_AGE_DAYS: "90",
          AUDIT_RETENTION_LIMIT: "10",
        },
      });
      await on.stop();
      expect(await names()).toContain(RETENTION_QUEUE.name);
      expect(await names()).toContain(DISPATCH_QUEUE.name);
      expect(await names()).toContain(REAPER_QUEUE.name);
    } finally {
      await reader.stop({ graceful: false, close: true });
    }
  }, 90_000);
});
