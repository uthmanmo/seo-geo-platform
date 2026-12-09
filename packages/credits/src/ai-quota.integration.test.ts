import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMigratedDatabase,
  startTestCluster,
  type TestCluster,
  type TestDatabase,
} from "@seo-geo/db/test-db";
import { runManualCheck } from "./ai-check.ts";
import { AiQuota, AiQuotaError, type AiQuotaErrorCode } from "./ai-quota.ts";
import { Ledger } from "./ledger.ts";

let cluster: TestCluster;
let db: TestDatabase;
let app: pg.Pool;
let admin: pg.Pool;
let quota: AiQuota;
let ledger: Ledger;
let actor: string;

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  app = new pg.Pool({ ...db.user, max: 20 });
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
  ledger = new Ledger({ pool: app });
  actor = randomUUID();
  await admin.query("insert into users (id, email) values ($1, $2)", [
    actor,
    `actor-${actor}@example.test`,
  ]);
}, 120_000);
afterAll(async () => {
  await app.end();
  await admin.end();
  await db.drop();
  await cluster.stop();
});

let n = 0;
const key = (p = "k"): string => `${p}:${String(n++)}`;

async function workspace(credits = 0): Promise<string> {
  const id = randomUUID();
  await admin.query(
    "insert into workspaces (id, name, slug, created_by) values ($1, 'W', $2, $3)",
    [id, `w-${id.slice(0, 12)}`, actor],
  );
  if (credits > 0)
    await ledger.grant(id, { amount: credits, key: key("seed"), actorUserId: actor });
  return id;
}

async function code(p: Promise<unknown>): Promise<AiQuotaErrorCode | "no_error"> {
  try {
    await p;
    return "no_error";
  } catch (error) {
    if (error instanceof AiQuotaError) return error.code;
    throw error;
  }
}

const W1 = new Date("2026-12-09T10:00:00Z"); // 2026-W50, period 2026-12
const W2 = new Date("2026-12-16T10:00:00Z"); // 2026-W51
const NEXT_MONTH = new Date("2027-01-06T10:00:00Z"); // 2027-W01, period 2027-01

describe("ai tracking quota", () => {
  it("counts a claim, replays the same key, and refuses the same slot twice in one week", async () => {
    const ws = await workspace();
    const prompt = randomUUID();
    const k = key("claim");
    const first = await quota.claim(ws, {
      plan: "pro",
      promptId: prompt,
      engine: "e1",
      at: W1,
      key: k,
    });
    expect(first.status).toBe("counted");
    const again = await quota.claim(ws, {
      plan: "pro",
      promptId: prompt,
      engine: "e1",
      at: W1,
      key: k,
    });
    expect(again.status).toBe("replay");
    if (first.status === "counted" && again.status === "replay")
      expect(again.runId).toBe(first.runId);
    const other = await quota.claim(ws, {
      plan: "pro",
      promptId: prompt,
      engine: "e1",
      at: W1,
      key: key("claim"),
    });
    expect(other).toEqual({ status: "refused", reason: "already_counted_this_week" });
    const nextWeek = await quota.claim(ws, {
      plan: "pro",
      promptId: prompt,
      engine: "e1",
      at: W2,
      key: key("claim"),
    });
    expect(nextWeek.status).toBe("counted");
    const rows = await admin.query<{ c: string }>(
      "select count(*)::text c from ai_tracking_runs where workspace_id = $1",
      [ws],
    );
    expect(rows.rows[0]?.c).toBe("2");
  });

  it("the same key with other content is a conflict", async () => {
    const ws = await workspace();
    const k = key("conflict");
    await quota.claim(ws, { plan: "pro", promptId: randomUUID(), engine: "e1", at: W1, key: k });
    expect(
      await code(
        quota.claim(ws, { plan: "pro", promptId: randomUUID(), engine: "e1", at: W1, key: k }),
      ),
    ).toBe("idempotency_conflict");
  });

  it("enforces the prompt and engine limits for a period, and a new period starts clean", async () => {
    const ws = await workspace();
    const [p1, p2, p3] = [randomUUID(), randomUUID(), randomUUID()];
    const c = (promptId: string, engine: string, at: Date) =>
      quota.claim(ws, { plan: "pro", promptId, engine, at, key: key("lim") });
    expect((await c(p1, "e1", W1)).status).toBe("counted");
    expect((await c(p2, "e2", W1)).status).toBe("counted");
    expect(await c(p3, "e1", W1)).toEqual({ status: "refused", reason: "prompt_limit" });
    expect(await c(p1, "e3", W1)).toEqual({ status: "refused", reason: "engine_limit" });
    // existing prompts and engines still work in another week of the same period
    expect((await c(p1, "e2", W2)).status).toBe("counted");
    const used = await quota.usage(ws, "pro", "2026-12");
    expect(used).toMatchObject({ runs: 3, prompts: 2, engines: 2 });
    // the next period resets by itself: nothing is zeroed or stored
    expect((await c(p3, "e3", NEXT_MONTH)).status).toBe("counted");
    expect(await quota.usage(ws, "pro", "2026-12")).toMatchObject({ runs: 3 });
    expect(await quota.usage(ws, "pro", "2027-01")).toMatchObject({ runs: 1, prompts: 1 });
  });

  it("a plan with no tracking refuses and writes nothing; an unknown plan is invalid", async () => {
    const ws = await workspace();
    expect(
      await quota.claim(ws, {
        plan: "basic",
        promptId: randomUUID(),
        engine: "e1",
        at: W1,
        key: key(),
      }),
    ).toEqual({ status: "refused", reason: "plan_has_no_tracking" });
    expect(
      await code(
        quota.claim(ws, { plan: "nope", promptId: randomUUID(), engine: "e1", at: W1, key: key() }),
      ),
    ).toBe("invalid_input");
    const rows = await admin.query<{ c: string }>(
      "select count(*)::text c from ai_tracking_runs where workspace_id = $1",
      [ws],
    );
    expect(rows.rows[0]?.c).toBe("0");
  });

  it("void frees the slot, is idempotent, and a voided run cannot be voided with another key twice", async () => {
    const ws = await workspace();
    const prompt = randomUUID();
    const first = await quota.claim(ws, {
      plan: "pro",
      promptId: prompt,
      engine: "e1",
      at: W1,
      key: key(),
    });
    if (first.status !== "counted") throw new Error("expected counted");
    const vk = key("void");
    expect(
      await quota.void(ws, { runId: first.runId, key: vk, reason: "engine returned nothing" }),
    ).toEqual({
      replay: false,
    });
    expect(
      await quota.void(ws, { runId: first.runId, key: vk, reason: "engine returned nothing" }),
    ).toEqual({
      replay: true,
    });
    expect(await quota.void(ws, { runId: first.runId, key: key("void"), reason: "again" })).toEqual(
      {
        replay: true,
      },
    );
    expect(await quota.usage(ws, "pro", "2026-12")).toMatchObject({ runs: 0, prompts: 0 });
    const retry = await quota.claim(ws, {
      plan: "pro",
      promptId: prompt,
      engine: "e1",
      at: W1,
      key: key(),
    });
    expect(retry.status).toBe("counted");
    expect(await code(quota.void(ws, { runId: randomUUID(), key: key(), reason: "x" }))).toBe(
      "run_not_found",
    );
  });

  it("concurrent claims for the last slot count exactly once", async () => {
    const ws = await workspace();
    const [p1, p2, p3] = [randomUUID(), randomUUID(), randomUUID()];
    await quota.claim(ws, { plan: "pro", promptId: p1, engine: "e1", at: W1, key: key() });
    const results = await Promise.all(
      [p2, p3, p3, p2].map((promptId) =>
        quota.claim(ws, { plan: "pro", promptId, engine: "e1", at: W1, key: key("race") }),
      ),
    );
    const counted = results.filter((r) => r.status === "counted").length;
    expect(counted).toBe(1);
    expect(await quota.usage(ws, "pro", "2026-12")).toMatchObject({ prompts: 2 });
  });

  it("the log is append-only and isolated per workspace", async () => {
    const ws = await workspace();
    const other = await workspace();
    await quota.claim(ws, {
      plan: "pro",
      promptId: randomUUID(),
      engine: "e1",
      at: W1,
      key: key(),
    });
    await expect(
      admin.query("update ai_tracking_runs set engine = 'x' where workspace_id = $1", [ws]),
    ).rejects.toThrow(/append-only/);
    await expect(
      admin.query("delete from ai_tracking_runs where workspace_id = $1", [ws]),
    ).rejects.toThrow(/append-only/);
    expect(await quota.usage(other, "pro", "2026-12")).toMatchObject({ runs: 0 });
  });
});

describe("manual check with credits", () => {
  const ok = (returned: number) => () => Promise.resolve({ returned, data: { returned } });

  it("charges the full price when all samples come back", async () => {
    const ws = await workspace(50);
    const out = await runManualCheck(ledger, {
      workspaceId: ws,
      checkId: key("chk"),
      price: 10,
      requested: 3,
      run: ok(3),
    });
    expect(out).toMatchObject({ replay: false, charged: 10, returned: 3 });
    expect(await ledger.balance(ws)).toBe(40);
  });

  it("charges proportionally for a partial result and releases the rest", async () => {
    const ws = await workspace(50);
    const out = await runManualCheck(ledger, {
      workspaceId: ws,
      checkId: key("chk"),
      price: 10,
      requested: 3,
      run: ok(2),
    });
    expect(out).toMatchObject({ charged: 7 });
    expect(await ledger.balance(ws)).toBe(43);
  });

  it("releases everything when nothing came back or the engine throws", async () => {
    const ws = await workspace(50);
    const none = await runManualCheck(ledger, {
      workspaceId: ws,
      checkId: key("chk"),
      price: 10,
      requested: 3,
      run: ok(0),
    });
    expect(none).toMatchObject({ charged: 0 });
    await expect(
      runManualCheck(ledger, {
        workspaceId: ws,
        checkId: key("chk"),
        price: 10,
        requested: 3,
        run: () => Promise.reject(new Error("upstream")),
      }),
    ).rejects.toThrow("upstream");
    expect(await ledger.balance(ws)).toBe(50);
    expect(await ledger.reservedTotal(ws)).toBe(0);
  });

  it("fails before the engine runs when credits are short", async () => {
    const ws = await workspace(5);
    let calls = 0;
    await expect(
      runManualCheck(ledger, {
        workspaceId: ws,
        checkId: key("chk"),
        price: 10,
        requested: 3,
        run: () => {
          calls += 1;
          return Promise.resolve({ returned: 3 });
        },
      }),
    ).rejects.toMatchObject({ code: "insufficient_credits" });
    expect(calls).toBe(0);
  });

  it("a repeated check id does not call the engine again and charges once", async () => {
    const ws = await workspace(50);
    const id = key("chk");
    let calls = 0;
    const run = () => {
      calls += 1;
      return Promise.resolve({ returned: 3 });
    };
    await runManualCheck(ledger, { workspaceId: ws, checkId: id, price: 10, requested: 3, run });
    const again = await runManualCheck(ledger, {
      workspaceId: ws,
      checkId: id,
      price: 10,
      requested: 3,
      run,
    });
    expect(again).toEqual({ replay: true, charged: null });
    expect(calls).toBe(1);
    expect(await ledger.balance(ws)).toBe(40);
  });
});

describe("monthly AI check cap (owner 2026-12-09 12:53)", () => {
  const ok = (returned: number) => () => Promise.resolve({ returned, data: { returned } });
  const cap = () => ({ quota, plan: "pro" }); // the test config caps pro at 2 checks a month
  const check = (ws: string, run: () => Promise<{ returned: number; data?: unknown }> = ok(3)) =>
    runManualCheck(ledger, {
      workspaceId: ws,
      checkId: key("cap"),
      price: 10,
      requested: 3,
      run,
      cap: cap(),
    });
  const month = new Date().toISOString().slice(0, 7);

  it("refuses the check after the cap, calls no engine, and spends nothing", async () => {
    const ws = await workspace(100);
    expect(await check(ws)).toMatchObject({ charged: 10 });
    expect(await check(ws)).toMatchObject({ charged: 10 });
    let calls = 0;
    const out = await check(ws, () => {
      calls += 1;
      return Promise.resolve({ returned: 3 });
    });
    expect(out).toEqual({
      replay: false,
      refused: true,
      reason: "monthly_check_limit",
      used: 2,
      limit: 2,
    });
    expect(calls).toBe(0);
    expect(await ledger.balance(ws)).toBe(80);
    expect(await quota.checkUsage(ws, "pro", month)).toEqual({ period: month, used: 2, limit: 2 });
  });

  it("does not count a check that was released in full, so a failed check gives the slot back", async () => {
    const ws = await workspace(100);
    expect(await check(ws, ok(0))).toMatchObject({ charged: 0 });
    expect(await check(ws)).toMatchObject({ charged: 10 });
    expect(await check(ws)).toMatchObject({ charged: 10 });
    expect(await check(ws)).toMatchObject({ refused: true });
  });

  it("counts only this workspace and has no cap for a plan without one", async () => {
    const a = await workspace(100);
    const b = await workspace(100);
    await check(a);
    await check(a);
    expect(await check(b)).toMatchObject({ charged: 10 });
    const free = new AiQuota({
      pool: app,
      config: { plans: { pro: { prompts: 2, engines: 2, checks: null } } },
    });
    expect(await free.checkUsage(a, "pro", month)).toMatchObject({ used: 2, limit: null });
  });

  it("two checks racing for the last slot never both pass", async () => {
    const ws = await workspace(100);
    await check(ws);
    const out = await Promise.all([check(ws), check(ws)]);
    const passed = out.filter((o) => !("refused" in o)).length;
    expect(passed).toBeLessThanOrEqual(1);
    expect((await quota.checkUsage(ws, "pro", month)).used).toBeLessThanOrEqual(2);
    expect(await ledger.reservedTotal(ws)).toBe(0);
  });

  it("a replayed check is not refused and does not call the engine again", async () => {
    const ws = await workspace(100);
    const id = key("rep");
    const input = {
      workspaceId: ws,
      checkId: id,
      price: 10,
      requested: 3,
      run: ok(3),
      cap: cap(),
    };
    expect(await runManualCheck(ledger, input)).toMatchObject({ charged: 10 });
    expect(await runManualCheck(ledger, input)).toEqual({ replay: true, charged: null });
    // At the cap, the replay of a counted check is still a replay, and a new check is refused.
    await check(ws);
    expect(await runManualCheck(ledger, input)).toEqual({ replay: true, charged: null });
    expect(await check(ws)).toMatchObject({ refused: true });
  });
});
