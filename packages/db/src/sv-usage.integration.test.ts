import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSvHooks, monthStartUtc, type SvHooksOptions } from "./sv-usage.js";
import {
  createMigratedDatabase,
  inTenant,
  startTestCluster,
  withClient,
  type TestCluster,
  type TestDatabase,
} from "./test-db.js";

// Z1.0: quota gate, usage recorder and provenance writer, against real PostgreSQL as app_user.

let cluster: TestCluster;
let db: TestDatabase;
const ids = {
  owner: randomUUID(),
  member: randomUUID(),
  ownerB: randomUUID(),
  wsA: randomUUID(),
  wsB: randomUUID(),
  subject: randomUUID(),
};
const NOW = new Date("2026-12-15T10:00:00Z");
const LAST_MONTH = new Date("2026-11-20T10:00:00Z");

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  await withClient(db.admin, async (c) => {
    await c.query(
      "insert into users (id, email) values ($1,'o@example.test'), ($2,'m@example.test'), ($3,'ob@example.test')",
      [ids.owner, ids.member, ids.ownerB],
    );
    await c.query(
      "insert into workspaces (id, name, slug, created_by) values ($1,'A','usg-a',$3), ($2,'B','usg-b',$4)",
      [ids.wsA, ids.wsB, ids.owner, ids.ownerB],
    );
    await c.query(
      "insert into memberships (workspace_id, user_id, role) values ($1,$3,'owner'), ($1,$4,'member'), ($2,$5,'owner')",
      [ids.wsA, ids.wsB, ids.owner, ids.member, ids.ownerB],
    );
    await c.query(
      `insert into sv_data_providers (id, category, display_name, method, free_tier, default_precision) values
       ('free_serp','serp','Free serp','self_hosted','F0','proxy'),
       ('paid_kw','keyword_metrics','Paid kw','api','paid','exact'),
       ('other_kw','keyword_metrics','Other kw','api','paid','exact'),
       ('lone_llm','llm','Lone llm','api','F1','estimate')`,
    );
    await c.query(
      `insert into sv_provider_bindings (workspace_id, category, mode, monthly_usd_cap, per_run_usd_cap) values
       ($1,'serp','free',0,0), ($1,'keyword_metrics','paid',10,2), ($2,'keyword_metrics','paid',1000,1000)`,
      [ids.wsA, ids.wsB],
    );
  });
}, 120_000);
afterAll(async () => {
  await db.drop();
  await cluster.stop();
});

function hooks(ws: string, extra: Partial<SvHooksOptions> & { user?: string } = {}) {
  const { user, ...rest } = extra;
  return createSvHooks({
    workspaceId: ws,
    now: () => NOW,
    withTenant: (fn) =>
      withClient(db.user, (c) =>
        inTenant(
          c,
          user === undefined ? { workspaceId: ws } : { workspaceId: ws, userId: user },
          () => fn(c),
        ),
      ),
    ...rest,
  });
}
const A = () => hooks(ids.wsA);
const serp = { id: "free_serp", category: "serp" };
const kw = { id: "paid_kw", category: "keyword_metrics" };
const llm = { id: "lone_llm", category: "llm" };

async function code(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return "ok";
  } catch (error) {
    return (error as { code?: string }).code ?? "error";
  }
}
const spend = (ws: string) =>
  withClient(db.admin, async (c) =>
    Number(
      (
        await c.query<{ s: string }>(
          "select coalesce(sum(est_cost_usd),0) s from sv_provider_usage where workspace_id=$1",
          [ws],
        )
      ).rows[0]?.s ?? 0,
    ),
  );

describe("quota gate", () => {
  it("denies when the category has no binding", async () => {
    expect(await A().allow(llm, { units: 1, unit: "call" })).toBe(false);
  });

  it("free mode: allows zero or unknown cost, denies any cost above zero", async () => {
    expect(await A().allow(serp, { units: 1, unit: "call" })).toBe(true);
    expect(await A().allow(serp, { units: 1, unit: "call", estCostUsd: 0 })).toBe(true);
    expect(await A().allow(serp, { units: 1, unit: "call", estCostUsd: 0.000001 })).toBe(false);
  });

  it("denies a negative or non-finite estimate", async () => {
    for (const estCostUsd of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(await A().allow(serp, { units: 1, unit: "call", estCostUsd })).toBe(false);
    }
    expect(await A().allow(serp, { units: -1, unit: "call" })).toBe(false);
  });

  it("paid mode: denies an unknown cost and a cost above the per-run cap", async () => {
    expect(await A().allow(kw, { units: 1, unit: "call" })).toBe(false);
    expect(await A().allow(kw, { units: 1, unit: "call", estCostUsd: 2.5 })).toBe(false);
    expect(await A().allow(kw, { units: 1, unit: "call", estCostUsd: 2 })).toBe(true);
  });

  it("paid mode: the monthly cap counts this month across the category, not last month or another workspace", async () => {
    const h = A();
    await h.recordUsage("paid_kw", { units: 1, unit: "call", estCostUsd: 2 });
    await h.recordUsage("other_kw", { units: 1, unit: "call", estCostUsd: 2 });
    await h.recordUsage("paid_kw", { units: 1, unit: "call", estCostUsd: 2 });
    await h.recordUsage("paid_kw", { units: 1, unit: "call", estCostUsd: 2 });
    // last month's spend and workspace B's spend must not count
    await hooks(ids.wsA, { now: () => LAST_MONTH }).recordUsage("paid_kw", {
      units: 1,
      unit: "call",
      estCostUsd: 50,
    });
    await hooks(ids.wsB).recordUsage("paid_kw", { units: 1, unit: "call", estCostUsd: 500 });
    // 8 spent this month in A, cap 10
    expect(await h.allow(kw, { units: 1, unit: "call", estCostUsd: 2 })).toBe(true);
    await h.recordUsage("other_kw", { units: 1, unit: "call", estCostUsd: 2 });
    expect(await h.allow(kw, { units: 1, unit: "call", estCostUsd: 0.01 })).toBe(false);
    // workspace B has its own binding and is far below its cap
    expect(await hooks(ids.wsB).allow(kw, { units: 1, unit: "call", estCostUsd: 1 })).toBe(true);
  });

  it("unit limit from config: counts this month's units for that provider only", async () => {
    const h = hooks(ids.wsA, { unitLimits: { free_serp: 5 } });
    await h.recordUsage("free_serp", { units: 4, unit: "call" });
    await hooks(ids.wsA, { now: () => LAST_MONTH }).recordUsage("free_serp", {
      units: 100,
      unit: "call",
    });
    expect(await h.allow(serp, { units: 1, unit: "call" })).toBe(true);
    expect(await h.allow(serp, { units: 2, unit: "call" })).toBe(false);
    // a provider without a configured limit has none
    expect(await A().allow(serp, { units: 1000, unit: "call" })).toBe(true);
  });

  it("monthStartUtc is the first instant of the UTC month", () => {
    expect(monthStartUtc(new Date("2026-12-31T23:59:59Z"))).toBe("2026-12-01T00:00:00.000Z");
    expect(monthStartUtc(new Date("2027-01-01T00:00:00Z"))).toBe("2027-01-01T00:00:00.000Z");
  });
});

describe("usage recorder", () => {
  it("stores units, unit, cost and the injected time, and a missing cost stays null", async () => {
    const before = await spend(ids.wsA);
    await A().recordUsage("free_serp", { units: 3, unit: "query" });
    expect(await spend(ids.wsA)).toBe(before);
    const row = await withClient(
      db.admin,
      async (c) =>
        (
          await c.query<{ units: string; est_cost_usd: string | null; occurred_at: Date }>(
            "select units, unit, est_cost_usd, occurred_at from sv_provider_usage where unit = 'query' and workspace_id = $1",
            [ids.wsA],
          )
        ).rows[0],
    );
    if (row === undefined) throw new Error("no row");
    expect(Number(row.units)).toBe(3);
    expect(row.est_cost_usd).toBeNull();
    expect(row.occurred_at.toISOString()).toBe(NOW.toISOString());
  });

  it("is append-only and tenant-bound: a usage row for another workspace is refused by the database", async () => {
    const wrong = createSvHooks({
      workspaceId: ids.wsB,
      now: () => NOW,
      withTenant: (fn) =>
        withClient(db.user, (c) => inTenant(c, { workspaceId: ids.wsA }, () => fn(c))),
    });
    expect(await code(wrong.recordUsage("free_serp", { units: 1, unit: "call" }))).toBe("42501");
  });

  it("a plain member cannot write usage, a job can", async () => {
    expect(
      await code(
        hooks(ids.wsA, { user: ids.member }).recordUsage("free_serp", { units: 1, unit: "call" }),
      ),
    ).toBe("42501");
    expect(await code(A().recordUsage("free_serp", { units: 1, unit: "call" }))).toBe("ok");
  });

  it("an unknown provider is refused by the foreign key", async () => {
    expect(await code(A().recordUsage("nope_provider", { units: 1, unit: "call" }))).toBe("23503");
  });
});

describe("provenance writer", () => {
  const result = {
    provenance: {
      providerId: "free_serp",
      method: "self_hosted",
      fetchedAt: "2026-12-15T09:00:00Z",
      dataAsOf: "2026-12-14T00:00:00Z",
      freeTier: "F0",
      precision: "proxy",
      notes: ["sampled"],
    },
  };

  it("writes the label for the subject", async () => {
    const h = hooks(ids.wsA, { subject: { table: "sv_sites", id: ids.subject } });
    await h.saveProvenance(result);
    const row = await withClient(
      db.admin,
      async (c) =>
        (
          await c.query<{
            precision: string;
            free_tier: string;
            notes: string[];
            workspace_id: string;
          }>("select * from sv_data_provenance where subject_id = $1", [ids.subject])
        ).rows[0],
    );
    if (row === undefined) throw new Error("no row");
    expect(row.precision).toBe("proxy");
    expect(row.free_tier).toBe("F0");
    expect(row.notes).toEqual(["sampled"]);
    expect(row.workspace_id).toBe(ids.wsA);
  });

  it("needs a subject, refuses a bad label, and a member cannot write it", async () => {
    await expect(A().saveProvenance(result)).rejects.toThrow(/subject/);
    const h = hooks(ids.wsA, { subject: { table: "sv_sites", id: randomUUID() } });
    expect(
      await code(h.saveProvenance({ provenance: { ...result.provenance, precision: "guess" } })),
    ).toBe("23514");
    expect(
      await code(
        hooks(ids.wsA, {
          user: ids.member,
          subject: { table: "sv_sites", id: randomUUID() },
        }).saveProvenance(result),
      ),
    ).toBe("42501");
  });
});
