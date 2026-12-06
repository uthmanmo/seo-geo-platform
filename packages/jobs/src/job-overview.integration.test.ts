import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMigratedDatabase,
  startTestCluster,
  type TestCluster,
  type TestDatabase,
} from "@seo-geo/db/test-db";
import { createBoss, installQueues } from "./boss.js";
import { getJobOverviewForStaff } from "./overview.js";
import { AUDIT_QUEUE } from "./queues.js";

// G1: the staff job overview through the database function (migration 0024), as app_user on a real
// PostgreSQL. Negative tests first: a user who is not staff gets nothing, and the answer is counts only.

let cluster: TestCluster;
let db: TestDatabase;
const ids = { staff: randomUUID(), plain: randomUUID(), unverified: randomUUID() };
let app: pg.Pool;

const code = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
    return "ok";
  } catch (e) {
    return (e as { code?: string }).code ?? "error";
  }
};

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  const admin = new pg.Client(db.admin);
  await admin.connect();
  try {
    for (const [id, name, verified] of [
      [ids.staff, "s", true],
      [ids.plain, "p", true],
      [ids.unverified, "u", false],
    ] as const) {
      await admin.query(
        "insert into users (id, email, email_verified_at) values ($1,$2, case when $3 then now() end)",
        [id, `${name}@example.test`, verified],
      );
    }
    for (const id of [ids.staff, ids.unverified])
      await admin.query("insert into staff_members (user_id, note) values ($1,'test fixture')", [
        id,
      ]);
  } finally {
    await admin.end();
  }
  app = new pg.Pool({ ...db.user, max: 2 });
}, 120_000);
afterAll(async () => {
  await app.end();
  await db.drop();
  await cluster.stop();
});

describe("sv_job_overview", () => {
  it("refuses a user who is not staff, an unverified staff row, an unknown id and null", async () => {
    for (const id of [ids.plain, ids.unverified, randomUUID()])
      expect(await code(getJobOverviewForStaff(app, id)), id).toBe("42501");
    expect(await code(app.query("select * from sv_job_overview($1)", [null]))).toBe("42501");
  });
  it("is not callable by anyone but app_user (public has no execute)", async () => {
    const r = await app.query<{ p: boolean }>(
      "select has_function_privilege('public', 'sv_job_overview(uuid)', 'execute') as p",
    );
    expect(r.rows[0]?.p).toBe(false);
  });
  it("returns no rows for staff before the queue tables exist", async () => {
    const rows = await getJobOverviewForStaff(app, ids.staff);
    expect(rows.every((r) => r.queued + r.running + r.succeeded + r.failed + r.dead === 0)).toBe(
      true,
    );
  });
  it("returns counts only for staff once queues exist, with no payload or ids in the answer", async () => {
    await installQueues(db.owner, "app_user", [AUDIT_QUEUE]);
    const boss = createBoss(db.user, { supervise: false });
    await boss.start();
    try {
      await boss.send(
        AUDIT_QUEUE.name,
        { secret: "payload-that-must-not-leak" },
        { singletonKey: "k1" },
      );
    } finally {
      await boss.stop({ graceful: true, close: true });
    }
    const raw = await app.query("select * from sv_job_overview($1)", [ids.staff]);
    expect(raw.fields.map((f) => f.name).sort()).toEqual(["n", "queue_name", "state"]);
    expect(JSON.stringify(raw.rows)).not.toContain("payload-that-must-not-leak");
    const rows = await getJobOverviewForStaff(app, ids.staff);
    expect(rows.find((r) => r.queue === AUDIT_QUEUE.name)?.queued).toBe(1);
  });
});
