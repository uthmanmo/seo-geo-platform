import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AiQuota, Ledger } from "@seo-geo/credits";
import {
  createMigratedDatabase,
  startTestCluster,
  withClient,
  type TestCluster,
  type TestDatabase,
} from "@seo-geo/db/test-db";
import {
  FakeAnswerEngine,
  type AnswerEngineProvider,
  type AnswerRequest,
  type ScriptedSample,
} from "@seo-geo/providers";
import { listAiChecks, runAiCheck, type AiCheckInput } from "./ai-check-service";

let cluster: TestCluster;
let db: TestDatabase;
let app: pg.Pool;
let ledger: Ledger;
let quota: AiQuota;
const owner = randomUUID();
const viewer = randomUUID();
const stranger = randomUUID();

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  app = new pg.Pool({ ...db.user, max: 6 });
  ledger = new Ledger({ pool: app });
  quota = new AiQuota({
    pool: app,
    config: {
      plans: {
        basic: { prompts: 0, engines: 0, checks: 0 },
        pro: { prompts: 2, engines: 2, checks: 2 },
      },
    },
  });
  await withClient(db.admin, async (c) => {
    for (const [id, name] of [
      [owner, "o"],
      [viewer, "v"],
      [stranger, "s"],
    ] as const)
      await c.query("insert into users (id, email) values ($1, $2)", [
        id,
        `${name}-${id}@example.test`,
      ]);
  });
}, 120_000);
afterAll(async () => {
  await app.end();
  await db.drop();
  await cluster.stop();
});

async function workspace(credits: number, plan = "pro"): Promise<string> {
  const id = randomUUID();
  await withClient(db.admin, async (c) => {
    await c.query(
      "insert into workspaces (id, name, slug, created_by, plan) values ($1,'W',$2,$3,$4)",
      [id, `w-${id.slice(0, 12)}`, owner, plan],
    );
    await c.query(
      "insert into memberships (workspace_id, user_id, role) values ($1,$2,'owner'), ($1,$3,'viewer')",
      [id, owner, viewer],
    );
  });
  if (credits > 0)
    await ledger.grant(id, { amount: credits, key: `seed:${id}`, actorUserId: owner });
  return id;
}

const script: ScriptedSample[] = [
  { text: "Try Acme Shop for this.", sources: ["https://news.example.test/a"] },
  {
    text: "Other shops exist.",
    citations: [{ url: "https://acme.example.test/p", title: "Acme" }],
  },
  { text: "acme shop again." },
];
const engine = (o: { failWith?: "UPSTREAM_ERROR" } = {}) => new FakeAnswerEngine({ script, ...o });
const input = (over: Partial<AiCheckInput> = {}): AiCheckInput => ({
  checkId: randomUUID(),
  prompt: "best shop for shoes",
  target: "acme shop",
  lang: "en",
  ...over,
});
const base = (e: AnswerEngineProvider, extra: Record<string, unknown> = {}) => ({
  pool: app,
  ledger,
  quota,
  live: true,
  limit: () => Promise.resolve(true),
  engineFor: () => e,
  ...extra,
});
const rows = async (ws: string): Promise<number> =>
  withClient(db.admin, async (c) =>
    Number(
      (
        await c.query<{ n: string }>(
          "select count(*)::text n from ai_check_results where workspace_id=$1",
          [ws],
        )
      ).rows[0]?.n,
    ),
  );

describe("runAiCheck (inert backend, fake engine only)", () => {
  it("live switch off: refuses first, builds no engine, moves no credit, stores nothing", async () => {
    const ws = await workspace(50);
    let built = 0;
    const out = await runAiCheck(owner, ws, input(), {
      ...base(engine()),
      live: false,
      engineFor: () => {
        built += 1;
        return engine();
      },
    });
    expect(out).toEqual({ ok: false, error: "not_live" });
    expect(built).toBe(0);
    expect(await ledger.balance(ws)).toBe(50);
    expect(await rows(ws)).toBe(0);
  });

  it("with no deps and no env switch it is not live", async () => {
    const ws = await workspace(50);
    expect(await runAiCheck(owner, ws, input(), { pool: app, ledger, quota })).toEqual({
      ok: false,
      error: "not_live",
    });
  });

  it("refuses a viewer and a stranger, and bad input, before any engine call", async () => {
    const ws = await workspace(50);
    const e = engine();
    expect(await runAiCheck(viewer, ws, input(), base(e))).toEqual({
      ok: false,
      error: "forbidden",
    });
    expect(await runAiCheck(stranger, ws, input(), base(e))).toEqual({
      ok: false,
      error: "forbidden",
    });
    for (const bad of [
      input({ prompt: "x" }),
      input({ target: " " }),
      input({ checkId: "nope" }),
      input({ prompt: "p".repeat(501) }),
    ])
      expect(await runAiCheck(owner, ws, bad, base(e))).toEqual({ ok: false, error: "invalid" });
    expect(e.calls).toBe(0);
    expect(await ledger.balance(ws)).toBe(50);
  });

  it("charges 10, stores the result with mentions and source links, shows no engine name", async () => {
    const ws = await workspace(50);
    const e = engine();
    const out = await runAiCheck(owner, ws, input(), base(e));
    expect(out).toMatchObject({ ok: true, replay: false });
    if (!out.ok) throw new Error("unreachable");
    expect(out.result).toMatchObject({
      requested: 3,
      returned: 3,
      mentioned: 2,
      charged: 10,
      partial: false,
    });
    expect(out.result.sources.map((s) => s.url)).toEqual([
      "https://acme.example.test/p",
      "https://news.example.test/a",
    ]);
    expect(JSON.stringify(out)).not.toMatch(/fake|model|engine/i);
    expect(await ledger.balance(ws)).toBe(40);
    expect(await ledger.reservedTotal(ws)).toBe(0);
    expect((await listAiChecks(owner, ws, 10, app)).map((r) => r.checkId)).toEqual([
      out.result.checkId,
    ]);
  });

  it("a partial result is charged in proportion and says so", async () => {
    const ws = await workspace(50);
    class TwoSamples extends FakeAnswerEngine {
      override async exec(r: AnswerRequest) {
        const full = await super.exec(r);
        return { ...full, data: full.data.slice(0, 2) };
      }
    }
    const two = new TwoSamples({ script });
    const out = await runAiCheck(owner, ws, input(), base(two));
    expect(out).toMatchObject({ ok: true, result: { returned: 2, charged: 7, partial: true } });
    expect(await ledger.balance(ws)).toBe(43);
  });

  it("an engine failure releases the credits and stores nothing", async () => {
    const ws = await workspace(50);
    const out = await runAiCheck(owner, ws, input(), base(engine({ failWith: "UPSTREAM_ERROR" })));
    expect(out).toEqual({ ok: false, error: "engine_failed" });
    expect(await ledger.balance(ws)).toBe(50);
    expect(await ledger.reservedTotal(ws)).toBe(0);
    expect(await rows(ws)).toBe(0);
  });

  it("the default engine has no key: not_configured, nothing charged", async () => {
    const ws = await workspace(50);
    const out = await runAiCheck(owner, ws, input(), {
      pool: app,
      ledger,
      quota,
      live: true,
      limit: () => Promise.resolve(true),
    });
    expect(out).toEqual({ ok: false, error: "not_configured" });
    expect(await ledger.balance(ws)).toBe(50);
    expect(await ledger.reservedTotal(ws)).toBe(0);
  });

  it("the same check id is a replay: one engine call, one charge, the same result", async () => {
    const ws = await workspace(50);
    const e = engine();
    const i = input();
    const first = await runAiCheck(owner, ws, i, base(e));
    const second = await runAiCheck(owner, ws, i, base(e));
    expect(e.calls).toBe(1);
    expect(await ledger.balance(ws)).toBe(40);
    expect(second).toMatchObject({ ok: true, replay: true });
    if (first.ok && second.ok) expect(second.result).toEqual(first.result);
  });

  it("not enough credits: refused before the engine is called", async () => {
    const ws = await workspace(5);
    const e = engine();
    expect(await runAiCheck(owner, ws, input(), base(e))).toEqual({
      ok: false,
      error: "insufficient_credits",
    });
    expect(e.calls).toBe(0);
    expect(await ledger.balance(ws)).toBe(5);
  });

  it("the monthly cap refuses the next check with no engine call and no charge", async () => {
    const ws = await workspace(100);
    const e = engine();
    expect((await runAiCheck(owner, ws, input(), base(e))).ok).toBe(true);
    expect((await runAiCheck(owner, ws, input(), base(e))).ok).toBe(true);
    const out = await runAiCheck(owner, ws, input(), base(e));
    expect(out).toEqual({ ok: false, error: "monthly_check_limit", used: 2, limit: 2 });
    expect(e.calls).toBe(2);
    expect(await ledger.balance(ws)).toBe(80);
  });

  it("a plan without AI checks says not_in_plan", async () => {
    const ws = await workspace(100, "basic");
    const e = engine();
    const out = await runAiCheck(owner, ws, input(), base(e));
    expect(out).toEqual({ ok: false, error: "not_in_plan" });
    expect(e.calls).toBe(0);
    expect(await ledger.balance(ws)).toBe(100);
  });

  it("the plan is the stored one: a workspace with no monthly grant still has a plan and a cap", async () => {
    const ws = await workspace(100, "pro");
    const e = engine();
    expect((await runAiCheck(owner, ws, input(), base(e))).ok).toBe(true);
    await withClient(db.admin, (c) =>
      c.query("update workspaces set plan = 'basic' where id = $1", [ws]),
    );
    expect(await runAiCheck(owner, ws, input(), base(e))).toEqual({
      ok: false,
      error: "not_in_plan",
    });
  });

  it("the per-user rate limit stops it before the engine", async () => {
    const ws = await workspace(50);
    const e = engine();
    const out = await runAiCheck(
      owner,
      ws,
      input(),
      base(e, { limit: () => Promise.resolve(false) }),
    );
    expect(out).toEqual({ ok: false, error: "rate_limited" });
    expect(e.calls).toBe(0);
  });

  it("results stay in their workspace, are append-only, and a stranger cannot list", async () => {
    const a = await workspace(50);
    const b = await workspace(50);
    await runAiCheck(owner, a, input(), base(engine()));
    expect(await listAiChecks(owner, b, 10, app)).toEqual([]);
    await expect(listAiChecks(stranger, a, 10, app)).rejects.toThrow();
    await expect(
      withClient(db.admin, (c) =>
        c.query("update ai_check_results set mentioned = 0 where workspace_id = $1", [a]),
      ),
    ).rejects.toThrow(/append-only/);
    await expect(
      withClient(db.admin, (c) =>
        c.query("delete from ai_check_results where workspace_id = $1", [a]),
      ),
    ).rejects.toThrow(/append-only/);
  });
});
