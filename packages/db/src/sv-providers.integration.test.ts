import { randomUUID } from "node:crypto";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMigratedDatabase,
  inTenant,
  startTestCluster,
  withClient,
  type TestCluster,
  type TestDatabase,
} from "./test-db.js";

// Z0.3: provider catalog, plan limits, bindings and usage log. Negative tests as app_user.

let cluster: TestCluster;
let db: TestDatabase;
const ids = {
  owner: randomUUID(),
  admin: randomUUID(),
  member: randomUUID(),
  ownerB: randomUUID(),
  wsA: randomUUID(),
  wsB: randomUUID(),
  siteB: randomUUID(),
};

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  await withClient(db.admin, async (c) => {
    await c.query(
      `insert into users (id, email) values ($1,'o@example.test'), ($2,'a@example.test'), ($3,'m@example.test'), ($4,'ob@example.test')`,
      [ids.owner, ids.admin, ids.member, ids.ownerB],
    );
    await c.query(
      "insert into workspaces (id, name, slug, created_by) values ($1,'A','svp-a',$3), ($2,'B','svp-b',$4)",
      [ids.wsA, ids.wsB, ids.owner, ids.ownerB],
    );
    await c.query(
      `insert into memberships (workspace_id, user_id, role) values ($1,$3,'owner'), ($1,$4,'admin'), ($1,$5,'member'), ($2,$6,'owner')`,
      [ids.wsA, ids.wsB, ids.owner, ids.admin, ids.member, ids.ownerB],
    );
    await c.query(
      "insert into sv_sites (id, workspace_id, domain, display_name, created_by) values ($1,$2,'b.example','B',$3)",
      [ids.siteB, ids.wsB, ids.ownerB],
    );
    await c.query(
      `insert into sv_data_providers (id, category, display_name, method, free_tier, default_precision)
       values ('fake_serp','serp','Fake','self_hosted','F0','proxy')`,
    );
    await c.query(
      "insert into sv_plan_limits (plan_key, limit_key, value) values ('trial','sites',1)",
    );
  });
}, 120_000);
afterAll(async () => {
  await db.drop();
  await cluster.stop();
});

async function code(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return "ok";
  } catch (error) {
    return (error as { code?: string }).code ?? "error";
  }
}
interface Who {
  ws: string;
  user?: string;
}
const run = <T>(who: Who, fn: (c: Client) => Promise<T>): Promise<T> =>
  withClient(db.user, (c) =>
    inTenant(
      c,
      who.user === undefined ? { workspaceId: who.ws } : { workspaceId: who.ws, userId: who.user },
      () => fn(c),
    ),
  );
const A = (user: string): Who => ({ ws: ids.wsA, user });
const job: Who = { ws: ids.wsA };

const bind = (who: Who, category: string, mode: string, monthly = 0, perRun = 0) =>
  run(who, (c) =>
    c.query(
      "insert into sv_provider_bindings (workspace_id, category, mode, monthly_usd_cap, per_run_usd_cap) values ($1,$2,$3,$4,$5)",
      [who.ws, category, mode, monthly, perRun],
    ),
  );

describe("catalog and limits are read-only for app_user", () => {
  it("can read, cannot write, update or delete", async () => {
    const r = await run(A(ids.member), (c) => c.query("select id from sv_data_providers"));
    expect(r.rowCount).toBe(1);
    expect(
      (await run(A(ids.member), (c) => c.query("select * from sv_plan_limits"))).rowCount,
    ).toBe(1);
    for (const sql of [
      "insert into sv_data_providers (id, category, display_name, method, free_tier, default_precision) values ('x_prov','serp','X','api','F0','exact')",
      "update sv_data_providers set enabled = true",
      "delete from sv_data_providers",
      "insert into sv_plan_limits (plan_key, limit_key, value) values ('p','l',1)",
      "update sv_plan_limits set value = 999",
      "delete from sv_plan_limits",
    ]) {
      expect(await code(run(A(ids.owner), (c) => c.query(sql))), sql).toBe("42501");
    }
  });

  it("the catalog refuses an enabled provider with a legal flag, a bad id and a negative limit (admin connection)", async () => {
    const ins = (id: string, enabled: boolean, flag: string | null) =>
      withClient(db.admin, (c) =>
        c.query(
          "insert into sv_data_providers (id, category, display_name, method, free_tier, default_precision, enabled, legal_flag) values ($1,'serp','X','api','F0','exact',$2,$3)",
          [id, enabled, flag],
        ),
      );
    expect(await code(ins("risky_one", true, "R2"))).toBe("23514");
    expect(await code(ins("risky_off", false, "R2"))).toBe("ok");
    expect(await code(ins("Bad Id", false, null))).toBe("23514");
    expect(
      await code(
        withClient(db.admin, (c) =>
          c.query("insert into sv_plan_limits (plan_key, limit_key, value) values ('t','neg',-1)"),
        ),
      ),
    ).toBe("23514");
  });
});

describe("sv_provider_bindings", () => {
  it("owner and admin can add a free binding, a member cannot", async () => {
    expect((await bind(A(ids.owner), "serp", "free")).rowCount).toBe(1);
    expect((await bind(A(ids.admin), "llm", "free")).rowCount).toBe(1);
    expect(await code(bind(A(ids.member), "backlink", "free"))).toBe("42501");
  });

  it("only the owner can create a paid or hybrid binding, and it needs a cap above zero to mean anything", async () => {
    expect(await code(bind(A(ids.admin), "keyword_metrics", "paid", 10, 1))).toBe("42501");
    expect(await code(bind(job, "keyword_metrics", "paid", 10, 1))).toBe("42501");
    expect(await code(bind(A(ids.owner), "keyword_metrics", "hybrid", 10, 1))).toBe("ok");
  });

  it("a free binding cannot carry a cap", async () => {
    expect(await code(bind(A(ids.owner), "crawl", "free", 5, 0))).toBe("23514");
    expect(await code(bind(A(ids.owner), "performance", "paid", -1, 0))).toBe("23514");
  });

  it("a job can write a free binding only", async () => {
    expect(await code(bind(job, "arabic_nlp", "free"))).toBe("ok");
    expect(await code(bind(job, "infra", "paid", 1, 1))).toBe("42501");
  });

  it("a job or an admin cannot switch an existing binding to paid, the owner can", async () => {
    await bind(A(ids.owner), "schema_validation", "free");
    const toPaid = (who: Who) =>
      run(who, (c) =>
        c.query(
          "update sv_provider_bindings set mode = 'paid', monthly_usd_cap = 5, per_run_usd_cap = 1 where category = 'schema_validation'",
        ),
      );
    expect(await code(toPaid(job))).toBe("42501");
    expect(await code(toPaid(A(ids.admin)))).toBe("42501");
    expect(await code(toPaid(A(ids.member)))).toBe("ok"); // zero rows updated: policy filters it out
    const still = await run(A(ids.owner), (c) =>
      c.query<{ mode: string }>(
        "select mode from sv_provider_bindings where category = 'schema_validation'",
      ),
    );
    expect(still.rows[0]?.mode).toBe("free");
    expect(await code(toPaid(A(ids.owner)))).toBe("ok");
  });

  it("one binding per category per workspace, no delete, no changing workspace or category", async () => {
    expect(await code(bind(A(ids.owner), "serp", "free"))).toBe("23505");
    expect(await code(run(A(ids.owner), (c) => c.query("delete from sv_provider_bindings")))).toBe(
      "42501",
    );
    expect(
      await code(
        run(A(ids.owner), (c) => c.query("update sv_provider_bindings set category = 'llm'")),
      ),
    ).toBe("42501");
    expect(
      await code(
        run(A(ids.owner), (c) =>
          c.query(`update sv_provider_bindings set workspace_id = '${ids.wsB}'`),
        ),
      ),
    ).toBe("42501");
  });

  it("rejects a chain that is not an array or is too long", async () => {
    const setChain = (v: string) =>
      run(A(ids.owner), (c) =>
        c.query("update sv_provider_bindings set chain = $1::jsonb where category = 'serp'", [v]),
      );
    expect(await code(setChain('{"a":1}'))).toBe("23514");
    expect(await code(setChain(JSON.stringify(Array.from({ length: 21 }, () => ({})))))).toBe(
      "23514",
    );
    expect(await code(setChain('[{"providerId":"fake_serp"}]'))).toBe("ok");
  });

  it("another workspace sees nothing and cannot change a binding", async () => {
    const other: Who = { ws: ids.wsB, user: ids.ownerB };
    expect((await run(other, (c) => c.query("select * from sv_provider_bindings"))).rowCount).toBe(
      0,
    );
    const r = await run(other, (c) => c.query("update sv_provider_bindings set mode = 'free'"));
    expect(r.rowCount).toBe(0);
    expect(
      (await withClient(db.user, (c) => c.query("select * from sv_provider_bindings"))).rowCount,
    ).toBe(0);
  });
});

describe("sv_provider_usage", () => {
  const log = (
    who: Who,
    units: number,
    cost: number | null = null,
    site: string | null = null,
    provider = "fake_serp",
  ) =>
    run(who, (c) =>
      c.query(
        "insert into sv_provider_usage (workspace_id, site_id, provider_id, units, unit, est_cost_usd) values ($1,$2,$3,$4,'call',$5)",
        [who.ws, site, provider, units, cost],
      ),
    );

  it("a job logs usage, an admin can, a member cannot", async () => {
    expect(await code(log(job, 3, 0.01))).toBe("ok");
    expect(await code(log(A(ids.admin), 1))).toBe("ok");
    expect(await code(log(A(ids.member), 1))).toBe("42501");
  });

  it("is append-only: no update, no delete, no truncate", async () => {
    expect(
      await code(run(A(ids.owner), (c) => c.query("update sv_provider_usage set units = 0"))),
    ).toBe("42501");
    expect(await code(run(A(ids.owner), (c) => c.query("delete from sv_provider_usage")))).toBe(
      "42501",
    );
    expect(await code(withClient(db.user, (c) => c.query("truncate sv_provider_usage")))).toBe(
      "42501",
    );
  });

  it("rejects negative units or cost and an unknown provider", async () => {
    expect(await code(log(job, -1))).toBe("23514");
    expect(await code(log(job, 1, -0.5))).toBe("23514");
    expect(await code(log(job, 1, null, null, "no_such"))).toBe("23503");
  });

  it("cannot log against another workspace, or against another workspace's site", async () => {
    const wrongWs = run(A(ids.owner), (c) =>
      c.query(
        "insert into sv_provider_usage (workspace_id, provider_id, units, unit) values ($1,'fake_serp',1,'call')",
        [ids.wsB],
      ),
    );
    expect(await code(wrongWs)).toBe("42501");
    expect(await code(log(job, 1, null, ids.siteB))).toBe("23503");
  });

  it("another workspace and a missing context read nothing; the window sum matches what was logged", async () => {
    expect(
      (
        await run({ ws: ids.wsB, user: ids.ownerB }, (c) =>
          c.query("select * from sv_provider_usage"),
        )
      ).rowCount,
    ).toBe(0);
    expect(
      (await withClient(db.user, (c) => c.query("select * from sv_provider_usage"))).rowCount,
    ).toBe(0);
    const sum = await run(A(ids.member), (c) =>
      c.query<{ units: string; cost: string }>(
        "select sum(units)::text as units, sum(est_cost_usd)::text as cost from sv_provider_usage where provider_id = 'fake_serp' and occurred_at >= date_trunc('month', now())",
      ),
    );
    expect(Number(sum.rows[0]?.units)).toBe(4);
    expect(Number(sum.rows[0]?.cost)).toBeCloseTo(0.01);
  });
});
