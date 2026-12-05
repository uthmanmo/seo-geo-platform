import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  dailyUnits,
  evaluateTriggers,
  loadPolicies,
  recordNotices,
  usageAgainstLimit,
  type Policy,
} from "./sv-trg.js";
import {
  createMigratedDatabase,
  inTenant,
  startTestCluster,
  withClient,
  type TestCluster,
  type TestDatabase,
} from "./test-db.js";

// Z1.4: notify-only trigger evaluator. Pure logic plus real PostgreSQL as app_user.

const NOW = new Date("2026-12-10T12:00:00Z");
const policy = (over: Partial<Policy> = {}): Policy => ({
  category: "serp",
  triggerKey: "TRG-USAGE",
  threshold: 80,
  unit: "percent_of_free_quota",
  provisional: true,
  setBy: "assistant_proposal",
  ...over,
});

describe("evaluateTriggers (pure)", () => {
  it("an unset policy never fires, whatever the metric says", () => {
    const out = evaluateTriggers({
      policies: [policy({ threshold: null, unit: null, setBy: "unset" })],
      metrics: [{ triggerKey: "TRG-USAGE", category: "serp", observed: 100000 }],
    });
    expect(out).toEqual([]);
  });
  it("fires at or above the threshold, not below, and carries who set the number", () => {
    const p = [policy()];
    const m = (observed: number) => [
      { triggerKey: "TRG-USAGE" as const, category: "serp", observed },
    ];
    expect(evaluateTriggers({ policies: p, metrics: m(79.99) })).toEqual([]);
    const hit = evaluateTriggers({ policies: p, metrics: m(80) });
    expect(hit).toHaveLength(1);
    expect(hit[0]).toMatchObject({ threshold: 80, provisional: true, setBy: "assistant_proposal" });
  });
  it("needs the sustained days when configured", () => {
    const p = [policy()];
    const base = { triggerKey: "TRG-USAGE" as const, category: "serp", observed: 90 };
    expect(
      evaluateTriggers({
        policies: p,
        metrics: [{ ...base, daysAtOrAbove: 6 }],
        sustainedDays: { "TRG-USAGE": 7 },
      }),
    ).toEqual([]);
    expect(
      evaluateTriggers({ policies: p, metrics: [{ ...base }], sustainedDays: { "TRG-USAGE": 7 } }),
    ).toEqual([]);
    expect(
      evaluateTriggers({
        policies: p,
        metrics: [{ ...base, daysAtOrAbove: 7 }],
        sustainedDays: { "TRG-USAGE": 7 },
      }),
    ).toHaveLength(1);
  });
  it("matches by trigger and category, ignores NaN and missing metrics", () => {
    const p = [policy()];
    expect(
      evaluateTriggers({
        policies: p,
        metrics: [{ triggerKey: "TRG-USAGE", category: "llm", observed: 99 }],
      }),
    ).toEqual([]);
    expect(
      evaluateTriggers({
        policies: p,
        metrics: [{ triggerKey: "TRG-MRR", category: "serp", observed: 99 }],
      }),
    ).toEqual([]);
    expect(
      evaluateTriggers({
        policies: p,
        metrics: [{ triggerKey: "TRG-USAGE", category: "serp", observed: Number.NaN }],
      }),
    ).toEqual([]);
    expect(evaluateTriggers({ policies: p, metrics: [] })).toEqual([]);
  });
});

describe("usageAgainstLimit (pure)", () => {
  const day = (offset: number) =>
    new Date(Date.UTC(2026, 11, 10 - offset)).toISOString().slice(0, 10);
  it("computes the rolling percent and the run of days at or above the threshold", () => {
    const daily: Record<string, number> = {};
    for (let i = 0; i < 12; i += 1) daily[day(i)] = 10; // 10 units a day
    // limit 100 units over a 10 day window: 100 percent from the day with ten full days behind it
    const r = usageAgainstLimit({
      daily,
      limit: 100,
      windowDays: 10,
      days: 3,
      thresholdPercent: 80,
      now: NOW,
    });
    expect(r.percent).toBe(100);
    expect(r.daysAtOrAbove).toBe(3);
  });
  it("stops the run at the first day below the threshold", () => {
    const daily: Record<string, number> = { [day(0)]: 90, [day(1)]: 0 };
    const r = usageAgainstLimit({
      daily,
      limit: 100,
      windowDays: 1,
      days: 5,
      thresholdPercent: 80,
      now: NOW,
    });
    expect(r.daysAtOrAbove).toBe(1);
    expect(r.percent).toBe(90);
  });
  it("a zero or negative limit never counts as a breach", () => {
    expect(
      usageAgainstLimit({
        daily: { [day(0)]: 5 },
        limit: 0,
        windowDays: 1,
        days: 1,
        thresholdPercent: 1,
        now: NOW,
      }),
    ).toEqual({ percent: 0, daysAtOrAbove: 0 });
  });
});

let cluster: TestCluster;
let db: TestDatabase;
const ids = {
  owner: randomUUID(),
  admin: randomUUID(),
  member: randomUUID(),
  ownerB: randomUUID(),
  wsA: randomUUID(),
  wsB: randomUUID(),
};

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  await withClient(db.admin, async (c) => {
    await c.query(
      "insert into users (id, email) values ($1,'o@example.test'), ($2,'a@example.test'), ($3,'m@example.test'), ($4,'ob@example.test')",
      [ids.owner, ids.admin, ids.member, ids.ownerB],
    );
    await c.query(
      "insert into workspaces (id, name, slug, created_by) values ($1,'A','trg-a',$3), ($2,'B','trg-b',$4)",
      [ids.wsA, ids.wsB, ids.owner, ids.ownerB],
    );
    await c.query(
      "insert into memberships (workspace_id, user_id, role) values ($1,$3,'owner'), ($1,$4,'admin'), ($1,$5,'member'), ($2,$6,'owner')",
      [ids.wsA, ids.wsB, ids.owner, ids.admin, ids.member, ids.ownerB],
    );
    await c.query(
      "insert into sv_data_providers (id, category, display_name, method, free_tier, default_precision) values ('trg_serp','serp','S','self_hosted','F0','proxy')",
    );
    await c.query(
      "insert into sv_provider_bindings (workspace_id, category, mode) values ($1,'serp','free')",
      [ids.wsA],
    );
    await c.query(
      "insert into sv_provider_usage (workspace_id, provider_id, units, unit, occurred_at) values ($1,'trg_serp',30,'call','2026-12-10T08:00:00Z'), ($1,'trg_serp',20,'call','2026-12-10T09:00:00Z'), ($1,'trg_serp',7,'call','2026-12-09T09:00:00Z'), ($2,'trg_serp',999,'call','2026-12-10T09:00:00Z')",
      [ids.wsA, ids.wsB],
    );
    await c
      .query(
        "insert into sv_provider_policies (category, trigger_key, threshold, unit, set_by) values ('serp','TRG-USAGE',80,'percent_of_free_quota','assistant_proposal')",
      )
      .catch(() => undefined);
  });
}, 120_000);
afterAll(async () => {
  await db.drop();
  await cluster.stop();
});

interface Who {
  ws: string;
  user?: string;
}
const run = <T>(who: Who, fn: (q: Parameters<typeof loadPolicies>[0]) => Promise<T>): Promise<T> =>
  withClient(db.user, (c) =>
    inTenant(
      c,
      who.user === undefined ? { workspaceId: who.ws } : { workspaceId: who.ws, userId: who.user },
      () => fn(c),
    ),
  );
const JOB: Who = { ws: ids.wsA };
async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return "ok";
  } catch (e) {
    return (e as { code?: string }).code ?? "error";
  }
}
const notice = {
  triggerKey: "TRG-USAGE" as const,
  category: "serp",
  observed: 85,
  threshold: 80,
  unit: "percent_of_free_quota",
  provisional: true,
  setBy: "assistant_proposal" as const,
};

describe("reading", () => {
  it("loads policies as app_user (the table holds the seeded test row only)", async () => {
    const rows = await run(JOB, (q) => loadPolicies(q));
    expect(Array.isArray(rows)).toBe(true);
  });
  it("sums usage per UTC day for this workspace only", async () => {
    const d = await run(JOB, (q) =>
      dailyUnits(q, { workspaceId: ids.wsA, providerId: "trg_serp", spanDays: 5, now: NOW }),
    );
    expect(d).toEqual({ "2026-12-10": 50, "2026-12-09": 7 });
  });
});

describe("writing notices", () => {
  it("the job writes a notice once per day, repeats are ignored", async () => {
    expect(
      await run(JOB, (q) =>
        recordNotices(q, { workspaceId: ids.wsA, notices: [notice], now: NOW }),
      ),
    ).toBe(1);
    expect(
      await run(JOB, (q) =>
        recordNotices(q, { workspaceId: ids.wsA, notices: [notice], now: NOW }),
      ),
    ).toBe(0);
    const next = new Date("2026-12-11T12:00:00Z");
    expect(
      await run(JOB, (q) =>
        recordNotices(q, { workspaceId: ids.wsA, notices: [notice], now: next }),
      ),
    ).toBe(1);
  });
  it("a user (even the owner) cannot write a notice, and a job cannot write for another workspace", async () => {
    const other = { ...notice, category: "llm" };
    expect(
      await code(
        run({ ws: ids.wsA, user: ids.owner }, (q) =>
          recordNotices(q, { workspaceId: ids.wsA, notices: [other], now: NOW }),
        ),
      ),
    ).toBe("42501");
    expect(
      await code(
        run(JOB, (q) => recordNotices(q, { workspaceId: ids.wsB, notices: [other], now: NOW })),
      ),
    ).toBe("42501");
  });
  it("refuses a final-looking value that is not the owner's", async () => {
    expect(
      await code(
        run(JOB, (q) =>
          recordNotices(q, {
            workspaceId: ids.wsA,
            notices: [{ ...notice, category: "llm", provisional: false }],
            now: NOW,
          }),
        ),
      ),
    ).toBe("23514");
  });
  it("members see notices of their workspace only; only owner or admin can mark one read", async () => {
    const seen = await run({ ws: ids.wsA, user: ids.member }, (q) =>
      q.query("select id from sv_trg_notices"),
    );
    expect(seen.rows.length).toBeGreaterThan(0);
    expect(
      (
        await run({ ws: ids.wsB, user: ids.ownerB }, (q) =>
          q.query("select id from sv_trg_notices"),
        )
      ).rows,
    ).toHaveLength(0);
    const member = await run({ ws: ids.wsA, user: ids.member }, (q) =>
      q.query("update sv_trg_notices set acknowledged_at = now()"),
    );
    expect(member.rowCount).toBe(0);
    const admin = await run({ ws: ids.wsA, user: ids.admin }, (q) =>
      q.query("update sv_trg_notices set acknowledged_at = now()"),
    );
    expect(admin.rowCount).toBeGreaterThan(0);
  });
  it("nothing else can be changed or deleted on a notice", async () => {
    for (const sql of [
      "update sv_trg_notices set threshold = 1",
      "update sv_trg_notices set observed = 1",
      "delete from sv_trg_notices",
    ]) {
      expect(await code(run({ ws: ids.wsA, user: ids.owner }, (q) => q.query(sql))), sql).toBe(
        "42501",
      );
    }
  });
});

describe("cannot switch or spend", () => {
  it("running an evaluation leaves bindings and usage untouched", async () => {
    const snap = () =>
      withClient(db.admin, async (c) => ({
        b: (
          await c.query(
            "select mode, monthly_usd_cap, per_run_usd_cap, chain from sv_provider_bindings order by id",
          )
        ).rows,
        u: (await c.query("select count(*)::int n, sum(units) s from sv_provider_usage")).rows,
      }));
    const before = await snap();
    const policies = await run(JOB, (q) => loadPolicies(q));
    const notices = evaluateTriggers({
      policies,
      metrics: [{ triggerKey: "TRG-USAGE", category: "serp", observed: 99, daysAtOrAbove: 9 }],
    });
    await run(JOB, (q) =>
      recordNotices(q, { workspaceId: ids.wsA, notices, now: new Date("2026-12-12T12:00:00Z") }),
    );
    expect(await snap()).toEqual(before);
  });
  it("the module contains no statement that writes bindings, usage or policies", () => {
    const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "sv-trg.ts"), "utf8");
    expect(src).not.toMatch(
      /(insert\s+into|update|delete\s+from)\s+sv_(provider_bindings|provider_usage|provider_policies|data_providers)/i,
    );
  });
});
