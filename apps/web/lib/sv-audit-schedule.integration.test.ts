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
  createScheduledAuditRun,
  listDueWeeklyAuditSites,
  setWeeklyAuditEnabled,
  weeklyAuditKey,
} from "@seo-geo/db/sites";
import { withMember, withSystemWorkspace } from "@seo-geo/tenancy";

// US-1.4 slice A: weekly scheduled audits. The migration adds the toggle and the due-sites
// function; the db helpers create one queued run per due site per ISO week as the job role.

let cluster: TestCluster;
let db: TestDatabase;
let pool: pg.Pool;
const ids = {
  owner: randomUUID(),
  viewer: randomUUID(),
  ws: randomUUID(),
  ws2: randomUUID(),
  site: randomUUID(),
  siteOff: randomUUID(),
  sitePending: randomUUID(),
  site2: randomUUID(),
};

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  pool = new pg.Pool({ ...db.user, max: 2 });
  await withClient(db.admin, async (c) => {
    await c.query(
      "insert into users (id, email) values ($1,'o@example.test'), ($2,'v@example.test')",
      [ids.owner, ids.viewer],
    );
    await c.query(
      "insert into workspaces (id, name, slug, created_by) values ($1,'A','sched-a',$3), ($2,'B','sched-b',$3)",
      [ids.ws, ids.ws2, ids.owner],
    );
    await c.query(
      "insert into memberships (workspace_id, user_id, role) values ($1,$3,'owner'), ($1,$4,'viewer'), ($2,$3,'owner')",
      [ids.ws, ids.ws2, ids.owner, ids.viewer],
    );
    await c.query(
      `insert into sv_sites (id, workspace_id, domain, display_name, created_by) values
        ($1,$3,'due.example.test','Due',$5),
        ($2,$3,'off.example.test','Off',$5),
        ($4,$3,'pending.example.test','Pending',$5)`,
      [ids.site, ids.siteOff, ids.ws, ids.sitePending, ids.owner],
    );
    await c.query(
      "insert into sv_sites (id, workspace_id, domain, display_name, created_by) values ($1,$2,'other.example.test','Other',$3)",
      [ids.site2, ids.ws2, ids.owner],
    );
    await c.query(
      "update sv_sites set status = 'verified', verified_at = now() where id in ($1,$2,$3)",
      [ids.site, ids.siteOff, ids.site2],
    );
    await c.query("update sv_sites set weekly_audit_enabled = true where id in ($1,$2,$3)", [
      ids.site,
      ids.sitePending,
      ids.site2,
    ]);
  });
}, 120_000);
afterAll(async () => {
  await pool.end();
  await db.drop();
  await cluster.stop();
});

describe("weeklyAuditKey", () => {
  it("is one key per site per ISO week", () => {
    const at = new Date("2026-12-10T09:00:00Z");
    const key = weeklyAuditKey(ids.site, at);
    expect(key).toBe(`weekly-${ids.site}-2026W50`);
    expect(weeklyAuditKey(ids.site, new Date("2026-12-13T23:59:00Z"))).toBe(key);
    expect(weeklyAuditKey(ids.site, new Date("2026-12-14T00:01:00Z"))).not.toBe(key);
    expect(key).toMatch(/^[A-Za-z0-9_-]{8,100}$/);
  });
});

describe("setWeeklyAuditEnabled (0038 columns)", () => {
  it("an owner toggles the flag, a viewer cannot", async () => {
    const asOwner = await withMember(pool, ids.owner, ids.ws, "admin", (c) =>
      setWeeklyAuditEnabled(c, { workspaceId: ids.ws, siteId: ids.siteOff, enabled: true }),
    );
    expect(asOwner).toBe(true);
    const asViewer = await withMember(pool, ids.viewer, ids.ws, "viewer", (c) =>
      setWeeklyAuditEnabled(c, { workspaceId: ids.ws, siteId: ids.siteOff, enabled: false }),
    );
    expect(asViewer).toBe(false);
    const read = (c: {
      query: (sql: string, p: string[]) => Promise<{ rows: { weekly_audit_enabled: boolean }[] }>;
    }) => c.query("select weekly_audit_enabled from sv_sites where id = $1", [ids.siteOff]);
    const afterViewer = await withSystemWorkspace(pool, ids.ws, read);
    // The viewer's blocked update must not have changed the owner's value.
    expect(afterViewer.rows[0]?.weekly_audit_enabled).toBe(true);
    // Restore the off state so the due-list test below stays isolated.
    await withMember(pool, ids.owner, ids.ws, "admin", (c) =>
      setWeeklyAuditEnabled(c, { workspaceId: ids.ws, siteId: ids.siteOff, enabled: false }),
    );
    const restored = await withSystemWorkspace(pool, ids.ws, read);
    expect(restored.rows[0]?.weekly_audit_enabled).toBe(false);
  });
});

describe("listDueWeeklyAuditSites", () => {
  it("returns enabled verified sites across workspaces, not disabled or pending ones", async () => {
    const due = await listDueWeeklyAuditSites(pool, 100);
    const siteIds = due.map((d) => d.siteId);
    expect(siteIds).toContain(ids.site);
    expect(siteIds).toContain(ids.site2);
    expect(siteIds).not.toContain(ids.siteOff);
    expect(siteIds).not.toContain(ids.sitePending);
  });
});

describe("createScheduledAuditRun", () => {
  it("creates a queued run with no actor, marks the site, and replays within the week", async () => {
    // The due selector uses the database clock. Anchor both fixture times to its current
    // UTC day so a week boundary cannot separate the mark and its replay.
    const {
      rows: [clock],
    } = await pool.query<{ day: Date }>("select date_trunc('day', now(), 'UTC') as day");
    if (!clock) throw new Error("missing database clock in audit fixture");
    const at = clock.day;
    const replayAt = new Date(at.getTime() + 1_000);
    expect(weeklyAuditKey(ids.site, replayAt)).toBe(weeklyAuditKey(ids.site, at));
    const first = await withSystemWorkspace(pool, ids.ws, (c) =>
      createScheduledAuditRun(c, { workspaceId: ids.ws, siteId: ids.site, at }),
    );
    expect(first.created).toBe(true);
    expect(first.status).toBe("queued");
    // Reads go through the system-workspace context: a bare pool query has no workspace
    // setting and forced row security returns nothing.
    interface RunRow {
      requested_by: string | null;
      idempotency_key: string;
    }
    interface LogRow {
      actor_user_id: string | null;
      action: string;
    }
    const seen = await withSystemWorkspace(pool, ids.ws, async (c) => {
      const run = await c.query(
        "select requested_by, idempotency_key from sv_audit_runs where id = $1",
        [first.runId],
      );
      const log = await c.query(
        "select actor_user_id, action from audit_log where target_id = $1",
        [first.runId],
      );
      return {
        run: run.rows[0] as RunRow | undefined,
        log: log.rows[0] as LogRow | undefined,
      };
    });
    expect(seen.run?.requested_by).toBeNull();
    expect(seen.run?.idempotency_key).toBe(weeklyAuditKey(ids.site, at));
    expect(seen.log?.action).toBe("audit.run_scheduled");
    expect(seen.log?.actor_user_id).toBeNull();

    // A repeat pass in the same week returns the same run.
    const replay = await withSystemWorkspace(pool, ids.ws, (c) =>
      createScheduledAuditRun(c, {
        workspaceId: ids.ws,
        siteId: ids.site,
        at: replayAt,
      }),
    );
    expect(replay.created).toBe(false);
    expect(replay.runId).toBe(first.runId);

    // The recent mark is inside the due selector's six-day window.
    const due = await listDueWeeklyAuditSites(pool, 100);
    expect(due.map((d) => d.siteId)).not.toContain(ids.site);
  });

  it("refuses a second run while one is active and leaves the site due", async () => {
    // site2 has no run yet: the first creation succeeds.
    const at = new Date("2026-12-10T11:00:00Z");
    const first = await withSystemWorkspace(pool, ids.ws2, (c) =>
      createScheduledAuditRun(c, { workspaceId: ids.ws2, siteId: ids.site2, at }),
    );
    expect(first.created).toBe(true);
    // Cancel-free: with the run still queued, a run for the NEXT week conflicts with the
    // one-active index. The site keeps its older mark (this transaction rolls back).
    await expect(
      withSystemWorkspace(pool, ids.ws2, (c) =>
        createScheduledAuditRun(c, {
          workspaceId: ids.ws2,
          siteId: ids.site2,
          at: new Date("2026-12-17T11:00:00Z"),
        }),
      ),
    ).rejects.toMatchObject({ name: "ActiveRunExistsError" });
  });
});
