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
import { createSpendHooks } from "./ai-engine-service";

let cluster: TestCluster;
let db: TestDatabase;
let app: pg.Pool;

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  app = new pg.Pool({ ...db.user, max: 3 });
}, 120_000);
afterAll(async () => {
  await app.end();
  await db.drop();
  await cluster.stop();
});

const entry = (est: number, measured: number | null) => ({
  costClass: "standard" as const,
  samplesRequested: 3,
  samplesReturned: 3,
  estUsd: est,
  measuredUsd: measured,
  inputTokens: 10,
  outputTokens: 5,
  searchCalls: 1,
  outcome: "ok" as const,
  errorCode: null,
});

describe("engine call log", () => {
  it("sums the month from measured cost, else the estimate", async () => {
    const hooks = createSpendHooks(app);
    expect(await hooks.spentThisMonthUsd()).toBe(0);
    await hooks.record(entry(0.06, 0.04));
    await hooks.record(entry(0.06, null));
    expect(await hooks.spentThisMonthUsd()).toBeCloseTo(0.1);
  });
  it("is append-only and unreadable for the app role", async () => {
    await expect(app.query("select * from engine_call_log")).rejects.toThrow();
    await expect(app.query("update engine_call_log set est_usd = 0")).rejects.toThrow();
    await withClient(db.admin, async (c) => {
      await expect(c.query("delete from engine_call_log")).rejects.toThrow();
    });
  });
  it("ignores last month's rows", async () => {
    await withClient(db.admin, async (c) => {
      await c.query(
        `insert into engine_call_log (cost_class, samples_requested, samples_returned, est_usd, outcome, created_at)
         values ('standard', 3, 3, 500, 'ok', now() - interval '40 days')`,
      );
    });
    const hooks = createSpendHooks(app);
    expect(await hooks.spentThisMonthUsd()).toBeLessThan(1);
  });
  it("sets a plan by slug through the operator command and audits it", async () => {
    const { run } = await import("../../../packages/credits/src/set-plan-cli");
    const uid = randomUUID();
    const wid = randomUUID();
    await withClient(db.admin, async (c) => {
      await c.query("insert into users (id, email) values ($1, $2)", [
        uid,
        `u-${uid}@example.test`,
      ]);
      await c.query(
        "insert into workspaces (id, name, slug, created_by) values ($1,'W','ws-one',$2)",
        [wid, uid],
      );
    });
    const res = await run({ slug: "ws-one", plan: "agency" }, db.owner);
    expect(res).toEqual({ from: "basic", to: "agency" });
    await withClient(db.admin, async (c) => {
      const p = await c.query<{ plan: string }>("select plan from workspaces where id = $1", [wid]);
      expect(p.rows[0]?.plan).toBe("agency");
      const a = await c.query(
        "select 1 from audit_log where workspace_id = $1 and action = 'workspace.plan_changed'",
        [wid],
      );
      expect(a.rowCount).toBe(1);
    });
    await expect(run({ slug: "nope", plan: "pro" }, db.owner)).rejects.toThrow(
      "workspace not found",
    );
  });
});
