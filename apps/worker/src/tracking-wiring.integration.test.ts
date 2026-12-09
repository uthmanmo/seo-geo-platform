import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AiQuota, AiTracking, type TrackingEngine } from "@seo-geo/credits";
import {
  createMigratedDatabase,
  startTestCluster,
  withClient,
  type TestCluster,
  type TestDatabase,
} from "@seo-geo/db/test-db";
import { runTrackingPass } from "@seo-geo/jobs";
import { buildJobsConfigs, NO_TRACKING_ENGINES, readJobsSettings } from "./jobs-config.js";

let cluster: TestCluster;
let db: TestDatabase;
let app: pg.Pool;
const uid = randomUUID();
const proWs = randomUUID();
const basicWs = randomUUID();
const idleWs = randomUUID();

const fake = (id: string) => {
  const e = {
    id,
    calls: 0,
    ask: () => {
      e.calls += 1;
      return Promise.resolve({ mentioned: true, sources: [{ url: "https://example.test/a" }] });
    },
  };
  return e satisfies TrackingEngine & { calls: number };
};

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  app = new pg.Pool({ ...db.user, max: 6 });
  await withClient(db.admin, async (c) => {
    await c.query("insert into users (id, email) values ($1, $2)", [uid, `u-${uid}@example.test`]);
    for (const [id, slug] of [
      [proWs, "pro-ws"],
      [basicWs, "basic-ws"],
      [idleWs, "idle-ws"],
    ] as const)
      await c.query("insert into workspaces (id, name, slug, created_by) values ($1,'W',$2,$3)", [
        id,
        slug,
        uid,
      ]);
    await c.query("update workspaces set plan = 'pro' where id in ($1, $2)", [proWs, idleWs]);
    for (const id of [proWs, basicWs])
      await c.query(
        "insert into ai_prompts (workspace_id, prompt, lang, target) values ($1,'best crm','en','Acme')",
        [id],
      );
  });
}, 120_000);
afterAll(async () => {
  await app.end();
  await db.drop();
  await cluster.stop();
});

describe("weekly tracking job wiring", () => {
  it("is dormant without settings and validates them", () => {
    expect(readJobsSettings({}).tracking).toBeUndefined();
    expect(
      readJobsSettings({ AI_TRACKING_CRON: "0 5 * * 1", AI_TRACKING_LIMIT: "50" }).tracking,
    ).toEqual({
      cron: "0 5 * * 1",
      limit: 50,
    });
    expect(() => readJobsSettings({ AI_TRACKING_CRON: "0 5 * * 1" })).toThrow(/AI_TRACKING_LIMIT/);
    expect(() => readJobsSettings({ AI_TRACKING_CRON: "daily", AI_TRACKING_LIMIT: "0" })).toThrow(
      /AI_TRACKING_CRON.*AI_TRACKING_LIMIT/,
    );
  });
  it("lists only non-basic workspaces with an active prompt, as the runtime role", async () => {
    const settings = readJobsSettings({ AI_TRACKING_CRON: "0 5 * * 1", AI_TRACKING_LIMIT: "10" });
    const cfg = buildJobsConfigs(app, settings).tracking;
    expect(cfg).toBeDefined();
    expect(await cfg?.list(10)).toEqual([{ workspaceId: proWs, plan: "pro" }]);
  });
  it("runs nothing with the shipped (empty) engine list", async () => {
    const settings = readJobsSettings({ AI_TRACKING_CRON: "0 5 * * 1", AI_TRACKING_LIMIT: "10" });
    const cfg = buildJobsConfigs(app, settings, NO_TRACKING_ENGINES).tracking;
    if (cfg === undefined) throw new Error("setup");
    expect(await runTrackingPass(cfg)).toEqual({ ran: 1, failed: 0 });
    const r = await withClient(db.admin, (c) => c.query("select 1 from ai_tracking_results"));
    expect(r.rowCount).toBe(0);
  });
  it("stores one result per slot with fake engines, and a rerun in the same week asks nothing", async () => {
    const e = fake("e1");
    const settings = readJobsSettings({ AI_TRACKING_CRON: "0 5 * * 1", AI_TRACKING_LIMIT: "10" });
    const at = new Date("2026-12-09T10:00:00Z");
    const cfg = buildJobsConfigs(
      app,
      settings,
      () => [e],
      () => at,
    ).tracking;
    if (cfg === undefined) throw new Error("setup");
    expect(await runTrackingPass(cfg)).toEqual({ ran: 1, failed: 0 });
    expect(await runTrackingPass(cfg)).toEqual({ ran: 1, failed: 0 });
    expect(e.calls).toBe(1);
    const t = new AiTracking({ pool: app, quota: new AiQuota({ pool: app }) });
    const [p] = await t.listPrompts(proWs);
    expect((await t.history(proWs, p?.id ?? "")).length).toBe(1);
  });
  it("a failing workspace does not block the others", async () => {
    const seen: string[] = [];
    const out = await runTrackingPass({
      limit: 5,
      list: () =>
        Promise.resolve([
          { workspaceId: "a", plan: "pro" },
          { workspaceId: "b", plan: "pro" },
        ]),
      run: (id) => {
        seen.push(id);
        return id === "a" ? Promise.reject(new Error("x")) : Promise.resolve();
      },
    });
    expect(out).toEqual({ ran: 1, failed: 1 });
    expect(seen).toEqual(["a", "b"]);
    await expect(
      runTrackingPass({ limit: 0, list: () => Promise.resolve([]), run: () => Promise.resolve() }),
    ).rejects.toThrow();
  });
});
