import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMigratedDatabase,
  startTestCluster,
  type TestCluster,
  type TestDatabase,
} from "@seo-geo/db/test-db";
import { AiQuota } from "./ai-quota.ts";
import { AiTracking, type TrackingEngine } from "./ai-tracking.ts";

let cluster: TestCluster;
let db: TestDatabase;
let app: pg.Pool;
let admin: pg.Pool;
let tracking: AiTracking;
let quota: AiQuota;

const newWorkspace = async (slug: string): Promise<string> => {
  const uid = randomUUID();
  const wid = randomUUID();
  await admin.query("insert into users (id, email) values ($1, $2)", [
    uid,
    `u-${uid}@example.test`,
  ]);
  await admin.query("insert into workspaces (id, name, slug, created_by) values ($1,'W',$2,$3)", [
    wid,
    slug,
    uid,
  ]);
  return wid;
};

function engine(id: string, mode: "ok" | "fail" | "mention" = "ok") {
  const e = {
    id,
    calls: 0,
    ask: (): Promise<{ mentioned: boolean; sources: { url: string }[] }> => {
      e.calls += 1;
      if (mode === "fail") return Promise.reject(new Error("upstream"));
      return Promise.resolve({
        mentioned: mode === "mention",
        sources: [{ url: "https://example.test/a" }, { url: "javascript:alert(1)" }],
      });
    },
  };
  return e satisfies TrackingEngine & { calls: number };
}

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  app = new pg.Pool({ ...db.user, max: 10 });
  admin = new pg.Pool({ ...db.admin, max: 4 });
  quota = new AiQuota({
    pool: app,
    config: {
      plans: {
        basic: { prompts: 0, engines: 0, checks: 0 },
        pro: { prompts: 2, engines: 2, checks: 2 },
      },
    },
  });
  tracking = new AiTracking({ pool: app, quota });
}, 120_000);
afterAll(async () => {
  await app.end();
  await admin.end();
  await db.drop();
  await cluster.stop();
});

const at = new Date("2026-12-09T10:00:00Z");
const nextWeek = new Date("2026-12-16T10:00:00Z");
const P = { lang: "en", target: "Acme" };

describe("prompts", () => {
  it("refuses on basic and past the plan limit, and frees a slot when one is switched off", async () => {
    const ws = await newWorkspace("t-prompts");
    expect(await tracking.createPrompt(ws, { plan: "basic", prompt: "best crm", ...P })).toEqual({
      ok: false,
      reason: "plan_has_no_tracking",
    });
    const a = await tracking.createPrompt(ws, { plan: "pro", prompt: "best crm", ...P });
    const b = await tracking.createPrompt(ws, { plan: "pro", prompt: "top crm tools", ...P });
    expect(a.ok && b.ok).toBe(true);
    expect(await tracking.createPrompt(ws, { plan: "pro", prompt: "third one", ...P })).toEqual({
      ok: false,
      reason: "prompt_limit",
    });
    expect(await tracking.createPrompt(ws, { plan: "pro", prompt: "x", ...P })).toEqual({
      ok: false,
      reason: "invalid",
    });
    if (!a.ok) throw new Error("setup");
    expect((await tracking.setActive(ws, "pro", a.id, false)).ok).toBe(true);
    expect((await tracking.createPrompt(ws, { plan: "pro", prompt: "third one", ...P })).ok).toBe(
      true,
    );
    expect((await tracking.setActive(ws, "pro", a.id, true)).reason).toBe("prompt_limit");
    expect((await tracking.listPrompts(ws)).length).toBe(3);
  });
  it("does not leak across workspaces", async () => {
    const w1 = await newWorkspace("t-iso-1");
    const w2 = await newWorkspace("t-iso-2");
    await tracking.createPrompt(w1, { plan: "pro", prompt: "only mine", ...P });
    expect(await tracking.listPrompts(w2)).toEqual([]);
  });
});

describe("weekly run", () => {
  it("stores one result per prompt, engine and week and never asks twice", async () => {
    const ws = await newWorkspace("t-run");
    await tracking.createPrompt(ws, { plan: "pro", prompt: "best crm", ...P });
    const e1 = engine("e1", "mention");
    const e2 = engine("e2");
    const first = await tracking.runWeek(ws, { plan: "pro", engines: [e1, e2], at });
    expect(first).toMatchObject({ week: "2026-W50", stored: 2, failed: 0, refused: 0 });
    const again = await tracking.runWeek(ws, { plan: "pro", engines: [e1, e2], at });
    expect(again).toMatchObject({ stored: 0, alreadyDone: 2 });
    expect(e1.calls).toBe(1);
    const next = await tracking.runWeek(ws, { plan: "pro", engines: [e1, e2], at: nextWeek });
    expect(next.stored).toBe(2);
    const [p] = await tracking.listPrompts(ws);
    const h = await tracking.history(ws, p?.id ?? "");
    expect(h.map((r) => `${r.week}:${r.engine}:${String(r.mentioned)}`)).toEqual([
      "2026-W51:e1:true",
      "2026-W51:e2:false",
      "2026-W50:e1:true",
      "2026-W50:e2:false",
    ]);
    expect(h[0]?.sources).toEqual([{ url: "https://example.test/a" }]);
  });
  it("voids the claim when the engine fails, so a retry the same week works", async () => {
    const ws = await newWorkspace("t-fail");
    await tracking.createPrompt(ws, { plan: "pro", prompt: "best crm", ...P });
    const bad = engine("e1", "fail");
    const r1 = await tracking.runWeek(ws, { plan: "pro", engines: [bad], at });
    expect(r1).toMatchObject({ stored: 0, failed: 1 });
    expect((await quota.usage(ws, "pro", "2026-12")).runs).toBe(0);
    const r2 = await tracking.runWeek(ws, { plan: "pro", engines: [engine("e1")], at });
    expect(r2.stored).toBe(1);
  });
  it("respects the engine limit and does nothing on basic", async () => {
    const ws = await newWorkspace("t-limit");
    await tracking.createPrompt(ws, { plan: "pro", prompt: "best crm", ...P });
    const r = await tracking.runWeek(ws, {
      plan: "pro",
      engines: [engine("e1"), engine("e2"), engine("e3")],
      at,
    });
    expect(r).toMatchObject({ stored: 2, refused: 1 });
    const b = engine("e1");
    expect(await tracking.runWeek(ws, { plan: "basic", engines: [b], at })).toMatchObject({
      stored: 0,
    });
    expect(b.calls).toBe(0);
  });
  it("results are append-only and unreachable from another workspace", async () => {
    const ws = await newWorkspace("t-ao");
    await tracking.createPrompt(ws, { plan: "pro", prompt: "best crm", ...P });
    await tracking.runWeek(ws, { plan: "pro", engines: [engine("e1")], at });
    await expect(app.query("update ai_tracking_results set mentioned = 0")).rejects.toThrow();
    await expect(admin.query("delete from ai_tracking_results")).rejects.toThrow();
    const other = await newWorkspace("t-ao-2");
    const [p] = await tracking.listPrompts(ws);
    expect(await tracking.history(other, p?.id ?? "")).toEqual([]);
  });
});
