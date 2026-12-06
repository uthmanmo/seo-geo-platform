import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { markRetentionEligible } from "./sv-audit-retention.js";
import {
  createMigratedDatabase,
  inTenant,
  startTestCluster,
  withClient,
  type TestCluster,
  type TestDatabase,
} from "./test-db.js";

// G2 (ADR-011 rule 1): marking finished runs past the retention age, as app_user on a real PostgreSQL.
// Marks only. Negative tests first: nothing is deleted or changed, users cannot call it or read the marks.

let cluster: TestCluster;
let db: TestDatabase;
const ids = { owner: randomUUID(), ws: randomUUID() };

type Q = Parameters<Parameters<typeof withClient>[1]>[0];
const asJob = <T>(fn: (c: Q) => Promise<T>): Promise<T> =>
  withClient(db.user, (c) => inTenant(c, {}, () => fn(c)));
const asUser = <T>(fn: (c: Q) => Promise<T>): Promise<T> =>
  withClient(db.user, (c) => inTenant(c, { workspaceId: ids.ws, userId: ids.owner }, () => fn(c)));
const admin = <T>(fn: (c: Q) => Promise<T>): Promise<T> => withClient(db.admin, fn);

/** A run in the given state, finished `daysAgo` days ago (not for queued or running). */
async function newRun(
  status: "queued" | "running" | "completed" | "failed" | "canceled",
  daysAgo = 0,
): Promise<string> {
  const site = randomUUID();
  const run = randomUUID();
  await admin(async (c) => {
    await c.query(
      "insert into sv_sites (id, workspace_id, domain, display_name, created_by, status, verified_at) values ($1,$2,$3,'S',$4,'verified', now())",
      [site, ids.ws, `r${site.slice(0, 8)}.example.test`, ids.owner],
    );
    await c.query(
      "insert into sv_audit_runs (id, workspace_id, site_id, requested_by) values ($1,$2,$3,$4)",
      [run, ids.ws, site, ids.owner],
    );
    if (status === "queued") return;
    await c.query(
      "update sv_audit_runs set status='running', started_at = now() - interval '200 days' where id=$1",
      [run],
    );
    if (status === "running") return;
    await c.query(
      "update sv_audit_runs set status=$2, finished_at = now() - make_interval(days => $3) where id=$1",
      [run, status, daysAgo],
    );
  });
  return run;
}
const marked = (run: string) =>
  admin(async (c) => {
    const r = await c.query("select 1 from sv_audit_retention_marks where run_id=$1", [run]);
    return r.rowCount === 1;
  });
const counts = () =>
  admin(async (c) => {
    const r = await c.query<{ runs: string; findings: string }>(
      "select (select count(*) from sv_audit_runs) runs, (select count(*) from sv_audit_findings) findings",
    );
    return { runs: Number(r.rows[0]?.runs), findings: Number(r.rows[0]?.findings) };
  });

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  await admin(async (c) => {
    await c.query("insert into users (id, email) values ($1,'o@example.test')", [ids.owner]);
    await c.query(
      "insert into workspaces (id, name, slug, created_by) values ($1,'A','ret-a',$2)",
      [ids.ws, ids.owner],
    );
  });
}, 120_000);
afterAll(async () => {
  await db.drop();
  await cluster.stop();
});

describe("retention marks", () => {
  it("refuses a user, and a bad age", async () => {
    await expect(asUser((c) => markRetentionEligible(c, 90, 10))).rejects.toMatchObject({
      code: "42501",
    });
    for (const age of [0, -5])
      await expect(asJob((c) => markRetentionEligible(c, age, 10))).rejects.toMatchObject({
        code: "22023",
      });
  });
  it("app_user cannot read, write or delete the marks, and has no delete right on runs", async () => {
    const old = await newRun("completed", 120);
    await asJob((c) => markRetentionEligible(c, 90, 100));
    const attempts = [
      "select * from sv_audit_retention_marks",
      `insert into sv_audit_retention_marks (run_id, workspace_id) values ('${randomUUID()}', '${ids.ws}')`,
      `delete from sv_audit_retention_marks where run_id = '${old}'`,
      `delete from sv_audit_runs where id = '${old}'`,
    ];
    for (const sql of attempts) {
      await expect(
        withClient(db.user, (c) => inTenant(c, {}, () => c.query(sql))),
      ).rejects.toMatchObject({
        code: "42501",
      });
    }
  });
  it("marks finished runs past the age and leaves young, queued and running runs alone", async () => {
    const oldDone = await newRun("completed", 100);
    const oldFailed = await newRun("failed", 95);
    const oldCanceled = await newRun("canceled", 91);
    const young = await newRun("completed", 10);
    const edge = await newRun("completed", 89);
    const queued = await newRun("queued");
    const running = await newRun("running");
    await asJob((c) => markRetentionEligible(c, 90, 100));
    expect(await Promise.all([oldDone, oldFailed, oldCanceled].map(marked))).toEqual([
      true,
      true,
      true,
    ]);
    expect(await Promise.all([young, edge, queued, running].map(marked))).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
  it("deletes and changes nothing: row counts and run state stay as they were", async () => {
    const run = await newRun("completed", 200);
    const before = await counts();
    const status = () =>
      admin(async (c) => {
        const r = await c.query<{ status: string; finished_at: Date }>(
          "select status, finished_at from sv_audit_runs where id=$1",
          [run],
        );
        return r.rows[0];
      });
    const was = await status();
    await asJob((c) => markRetentionEligible(c, 90, 100));
    expect(await counts()).toEqual(before);
    expect(await status()).toEqual(was);
  });
  it("marks a run once, honours the limit, and a second pass marks nothing new", async () => {
    const a = await newRun("completed", 300);
    const b = await newRun("completed", 301);
    await admin((c) =>
      c.query("delete from sv_audit_retention_marks where run_id = any($1)", [[a, b]]),
    );
    expect(await asJob((c) => markRetentionEligible(c, 90, 1))).toBe(1);
    const again = await asJob((c) => markRetentionEligible(c, 90, 1000));
    expect(again).toBeGreaterThanOrEqual(1);
    expect(await asJob((c) => markRetentionEligible(c, 90, 1000))).toBe(0);
    expect(await Promise.all([a, b].map(marked))).toEqual([true, true]);
  });
});
