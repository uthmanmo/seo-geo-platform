import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMigratedDatabase,
  startTestCluster,
  type TestCluster,
  type TestDatabase,
} from "@seo-geo/db/test-db";
import { Ledger } from "./ledger.ts";
import { planFromGrant, readUsage } from "./usage.ts";

let cluster: TestCluster;
let db: TestDatabase;
let app: pg.Pool;
let admin: pg.Pool;
let ledger: Ledger;
let actor: string;
const allowances = { basic: 1000, pro: 5000, agency: 20000 };
const period = new Date().toISOString().slice(0, 7);

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  app = new pg.Pool({ ...db.user, max: 10 });
  admin = new pg.Pool({ ...db.admin, max: 4 });
  ledger = new Ledger({ pool: app });
  actor = randomUUID();
  await admin.query("insert into users (id, email) values ($1, $2)", [
    actor,
    `a-${actor}@example.test`,
  ]);
}, 120_000);
afterAll(async () => {
  await app.end();
  await admin.end();
  await db.drop();
  await cluster.stop();
});

async function workspace(): Promise<string> {
  const id = randomUUID();
  await admin.query(
    "insert into workspaces (id, name, slug, created_by) values ($1, 'W', $2, $3)",
    [id, `w-${id.slice(0, 12)}`, actor],
  );
  return id;
}

describe("usage summary", () => {
  it("separates plan credits from kept credits, groups use by action and folds refunds in", async () => {
    const ws = await workspace();
    await admin.query("update workspaces set plan = 'pro' where id = $1", [ws]);
    await ledger.grant(ws, { amount: 5000, key: `monthly:${period}:grant`, actorUserId: actor });
    await ledger.purchase(ws, { amount: 500, key: "buy:1", actorUserId: actor });
    // an AI check: reserve 10, commit 10
    const chk = await ledger.reserve(ws, { amount: 10, key: "check:c1:reserve" });
    await ledger.commit(ws, chk.reservationId, 10, "check:c1:commit");
    // a site audit: reserve 50, commit 30 (20 released)
    const aud = await ledger.reserve(ws, { amount: 50, key: "audit-run:r1:reserve" });
    await ledger.commit(ws, aud.reservationId, 30, "audit-run:r1:commit");
    // an AI check released in full
    const failed = await ledger.reserve(ws, { amount: 10, key: "check:c2:reserve" });
    await ledger.release(ws, failed.reservationId, "check:c2:release");
    // a running action
    await ledger.reserve(ws, { amount: 7, key: "check:c3:reserve" });

    const u = await readUsage(app, ws, { period, allowances });
    expect(u.balance).toBe(5000 + 500 - 10 - 30 - 7);
    expect(u.held).toBe(7);
    expect(u.allowance).toEqual({ granted: 5000, used: 47, remaining: 4953 });
    expect(u.keptCredits).toBe(5453 - 4953);
    expect(u.plan).toBe("pro");
    const aiCheck = u.byAction.find((a) => a.action === "ai_check");
    const audit = u.byAction.find((a) => a.action === "audit");
    expect(aiCheck).toEqual({ action: "ai_check", used: 27, returned: 10 });
    expect(audit).toEqual({ action: "audit", used: 50, returned: 20 });
    const statuses = Object.fromEntries(
      u.history
        .filter((i) => i.type === "action")
        .map((i) => [`${i.action ?? ""}:${String(i.change)}`, i.status]),
    );
    expect(statuses["audit:-30"]).toBe("partly_returned");
    expect(statuses["ai_check:-10"]).toBe("charged");
    expect(statuses["ai_check:0"]).toBe("returned");
    expect(statuses["ai_check:-7"]).toBe("held");
    expect(u.history.some((i) => i.type === "plan_credits" && i.change === 5000)).toBe(true);
    expect(u.history.some((i) => i.type === "purchase" && i.change === 500)).toBe(true);
  });

  it("keeps purchased credits when the allowance is used up, and shows a later refund as returned", async () => {
    const ws = await workspace();
    await ledger.grant(ws, { amount: 100, key: `monthly:${period}:grant`, actorUserId: actor });
    await ledger.purchase(ws, { amount: 300, key: "buy:2", actorUserId: actor });
    const r = await ledger.reserve(ws, { amount: 150, key: "audit-run:r2:reserve" });
    await ledger.commit(ws, r.reservationId, 150, "audit-run:r2:commit");
    await ledger.refund(ws, r.reservationId, 40, "audit-run:r2:refund");
    const u = await readUsage(app, ws, { period, allowances: { starter: 100 } });
    expect(u.allowance).toEqual({ granted: 100, used: 100, remaining: 0 });
    expect(u.balance).toBe(100 + 300 - 150 + 40);
    expect(u.keptCredits).toBe(u.balance);
    expect(u.plan).toBe("basic");
    const item = u.history.find((i) => i.type === "action");
    expect(item).toMatchObject({ change: -110, status: "partly_returned" });
  });

  it("a workspace with no grant has no allowance block, and still has its stored plan", async () => {
    const ws = await workspace();
    await ledger.purchase(ws, { amount: 25, key: "buy:3", actorUserId: actor });
    const u = await readUsage(app, ws, { period, allowances });
    expect(u.allowance).toBeNull();
    expect(u.plan).toBe("basic");
    expect(u.keptCredits).toBe(25);
    expect(u.resetsAt > new Date().toISOString()).toBe(true);
  });

  it("does not leak another workspace's rows", async () => {
    const a = await workspace();
    const b = await workspace();
    await ledger.purchase(a, { amount: 99, key: "buy:4", actorUserId: actor });
    const u = await readUsage(app, b, { period, allowances });
    expect(u.balance).toBe(0);
    expect(u.history).toEqual([]);
  });

  it("matches a plan only when exactly one allowance equals the grant", () => {
    expect(planFromGrant(5000, allowances)).toBe("pro");
    expect(planFromGrant(5000, { a: 5000, b: 5000 })).toBeNull();
    expect(planFromGrant(undefined, allowances)).toBeNull();
    expect(planFromGrant(123, allowances)).toBeNull();
  });
});
