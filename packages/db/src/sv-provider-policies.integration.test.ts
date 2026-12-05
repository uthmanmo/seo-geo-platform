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

// Z0.6: provisional switch triggers. Notify only, nothing seeded, no invented numbers.

let cluster: TestCluster;
let db: TestDatabase;
const ids = { owner: randomUUID(), ws: randomUUID() };

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  await withClient(db.admin, async (c) => {
    await c.query("insert into users (id, email) values ($1,'o@example.test')", [ids.owner]);
    await c.query("insert into workspaces (id, name, slug, created_by) values ($1,'A','pp-a',$2)", [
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
const asUser = (sql: string) =>
  withClient(db.user, (c) =>
    inTenant(c, { workspaceId: ids.ws, userId: ids.owner }, () => c.query(sql)),
  );

describe("sv_provider_policies", () => {
  it("is empty after migration: no number is seeded", async () => {
    expect((await admin("select count(*)::int as n from sv_provider_policies")).rows[0]).toEqual({
      n: 0,
    });
  });

  it("app_user can read, and cannot insert, update or delete", async () => {
    await admin(
      "insert into sv_provider_policies (category, trigger_key) values ('serp','TRG-CLIENTS')",
    );
    expect((await asUser("select * from sv_provider_policies")).rowCount).toBe(1);
    for (const sql of [
      "insert into sv_provider_policies (category, trigger_key) values ('llm','TRG-MRR')",
      "update sv_provider_policies set threshold = 1, unit = 'x', set_by = 'owner'",
      "delete from sv_provider_policies",
    ]) {
      expect(await code(asUser(sql)), sql).toBe("42501");
    }
  });

  it("defaults are unset, provisional and notify-only", async () => {
    const r = await admin(
      "select threshold, unit, provisional, set_by, notify_only from sv_provider_policies where category = 'serp'",
    );
    expect(r.rows[0]).toEqual({
      threshold: null,
      unit: null,
      provisional: true,
      set_by: "unset",
      notify_only: true,
    });
  });

  it("can never be made to switch or spend: notify_only cannot be false", async () => {
    expect(
      await code(
        admin(
          "insert into sv_provider_policies (category, trigger_key, notify_only) values ('llm','TRG-USAGE',false)",
        ),
      ),
    ).toBe("23514");
    expect(await code(admin("update sv_provider_policies set notify_only = false"))).toBe("23514");
  });

  it("a value needs a unit and a source, and an unset row has neither", async () => {
    const ins = (cols: string, vals: string) =>
      admin(
        `insert into sv_provider_policies (category, trigger_key, ${cols}) values ('backlink','TRG-RISK', ${vals})`,
      );
    expect(await code(ins("threshold", "5"))).toBe("23514");
    expect(await code(ins("threshold, unit", "5, 'pct'"))).toBe("23514");
    expect(await code(ins("unit, set_by", "'pct', 'unset'"))).toBe("23514");
    expect(await code(ins("threshold, unit, set_by", "-1, 'pct', 'assistant_proposal'"))).toBe(
      "23514",
    );
    expect(await code(ins("threshold, unit, set_by", "5, 'pct', 'assistant_proposal'"))).toBe("ok");
  });

  it("only the owner's number can be final, and keys are validated and unique", async () => {
    const ins = (cat: string, key: string, extra = "") =>
      admin(
        `insert into sv_provider_policies (category, trigger_key${extra ? ", threshold, unit, set_by, provisional" : ""}) values ('${cat}','${key}'${extra})`,
      );
    expect(
      await code(ins("keyword_metrics", "TRG-MRR", ", 1, 'usd', 'assistant_proposal', false")),
    ).toBe("23514");
    expect(await code(ins("keyword_metrics", "TRG-MRR", ", 1, 'usd', 'owner', false"))).toBe("ok");
    expect(await code(ins("keyword_metrics", "TRG-MRR"))).toBe("23505");
    expect(await code(ins("keyword_metrics", "TRG-NOPE"))).toBe("23514");
    expect(await code(ins("not_a_category", "TRG-MRR"))).toBe("23514");
  });
});
