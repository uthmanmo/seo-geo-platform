import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMigratedDatabase,
  inTenant,
  startTestCluster,
  withClient,
  type TestCluster,
  type TestDatabase,
} from "./test-db.js";

// Z0.5: versioned score configs. Global, read-only for app_user, immutable once activated.

let cluster: TestCluster;
let db: TestDatabase;
const ids = { owner: randomUUID(), ws: randomUUID() };

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  await withClient(db.admin, async (c) => {
    await c.query("insert into users (id, email) values ($1,'o@example.test')", [ids.owner]);
    await c.query("insert into workspaces (id, name, slug, created_by) values ($1,'A','sc-a',$2)", [
      ids.ws,
      ids.owner,
    ]);
    await c.query("insert into memberships (workspace_id, user_id, role) values ($1,$2,'owner')", [
      ids.ws,
      ids.owner,
    ]);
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
const admin = (sql: string, params: unknown[] = []) =>
  withClient(db.admin, (c) => c.query(sql, params));
const add = (key: string, version: number, weights: unknown, status = "draft") =>
  admin(
    `insert into sv_score_configs (score_key, version, weights, formula_note, status, activated_at)
     values ($1,$2,$3::jsonb,'note',$4, case when $4 = 'draft' then null else now() end)`,
    [key, version, JSON.stringify(weights), status],
  );

describe("sv_score_configs access", () => {
  it("app_user can read and cannot write, update or delete", async () => {
    await add("seo_health", 1, { technical: 1, content: 1 });
    const read = await withClient(db.user, (c) =>
      inTenant(c, { workspaceId: ids.ws, userId: ids.owner }, () =>
        c.query("select score_key from sv_score_configs"),
      ),
    );
    expect(read.rowCount).toBe(1);
    for (const sql of [
      "insert into sv_score_configs (score_key, version, weights, formula_note) values ('x_score',1,'{}','n')",
      "update sv_score_configs set weights = '{\"a\":1}'",
      "delete from sv_score_configs",
    ]) {
      const r = withClient(db.user, (c) =>
        inTenant(c, { workspaceId: ids.ws, userId: ids.owner }, () => c.query(sql)),
      );
      expect(await code(r), sql).toBe("42501");
    }
  });
});

describe("sv_score_configs rules", () => {
  it("weights must be an object of non-negative numbers", async () => {
    expect(await code(add("w_ok", 1, { a: 0, b: 2.5 }))).toBe("ok");
    expect(await code(add("w_array", 1, [1, 2]))).toBe("23514");
    expect(await code(add("w_text", 1, { a: "high" }))).toBe("23514");
    expect(await code(add("w_neg", 1, { a: -1 }))).toBe("23514");
    expect(await code(add("w_null", 1, { a: null }))).toBe("23514");
    expect(await code(add("w_nested", 1, { a: { b: 1 } }))).toBe("23514");
  });

  it("score key and version are validated and unique together", async () => {
    expect(await code(add("Bad Key", 1, {}))).toBe("23514");
    expect(await code(add("v_zero", 0, {}))).toBe("23514");
    expect(await code(add("dup_ver", 1, {}))).toBe("ok");
    expect(await code(add("dup_ver", 1, {}))).toBe("23505");
  });

  it("a draft has no activation time and an active one must have it", async () => {
    expect(
      await code(
        admin(
          "insert into sv_score_configs (score_key, version, weights, formula_note, status) values ('act_a',1,'{}','n','active')",
        ),
      ),
    ).toBe("23514");
    expect(
      await code(
        admin(
          "insert into sv_score_configs (score_key, version, weights, formula_note, activated_at) values ('act_b',1,'{}','n',now())",
        ),
      ),
    ).toBe("23514");
  });

  it("only one version of a score can be active", async () => {
    expect(await code(add("one_active", 1, { a: 1 }, "active"))).toBe("ok");
    expect(await code(add("one_active", 2, { a: 2 }, "active"))).toBe("23505");
    expect(await code(add("one_active", 3, { a: 3 }, "draft"))).toBe("ok");
  });

  it("an active or retired version never changes its weights, note, key or version", async () => {
    await add("frozen", 1, { a: 1 }, "active");
    for (const set of [
      "weights = '{\"a\":9}'",
      "formula_note = 'changed'",
      "version = 5",
      "score_key = 'other_key'",
    ]) {
      expect(
        await code(admin(`update sv_score_configs set ${set} where score_key = 'frozen'`)),
        set,
      ).toBe("23514");
    }
  });

  it("a draft can be edited and activated, an active one can be retired, a retired one stays retired", async () => {
    await add("life", 1, { a: 1 });
    expect(
      await code(
        admin("update sv_score_configs set weights = '{\"a\":2}' where score_key = 'life'"),
      ),
    ).toBe("ok");
    expect(
      await code(
        admin(
          "update sv_score_configs set status = 'active', activated_at = now() where score_key = 'life'",
        ),
      ),
    ).toBe("ok");
    expect(
      await code(
        admin(
          "update sv_score_configs set status = 'draft', activated_at = null where score_key = 'life'",
        ),
      ),
    ).toBe("23514");
    expect(
      await code(admin("update sv_score_configs set status = 'retired' where score_key = 'life'")),
    ).toBe("ok");
    expect(
      await code(admin("update sv_score_configs set status = 'active' where score_key = 'life'")),
    ).toBe("23514");
  });

  it("new rows are provisional by default", async () => {
    await add("prov", 1, { a: 1 });
    const r = await admin("select provisional from sv_score_configs where score_key = 'prov'");
    expect(r.rows[0]).toEqual({ provisional: true });
  });
});
