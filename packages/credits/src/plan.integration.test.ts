import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMigratedDatabase,
  startTestCluster,
  type TestCluster,
  type TestDatabase,
} from "@seo-geo/db/test-db";
import { readWorkspacePlan, setWorkspacePlan } from "./plan.ts";

let cluster: TestCluster;
let db: TestDatabase;
let app: pg.Pool;
let admin: pg.Pool;
let actor: string;

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  app = new pg.Pool({ ...db.user, max: 4 });
  admin = new pg.Pool({ ...db.admin, max: 4 });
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
  await admin.query("insert into workspaces (id, name, slug, created_by) values ($1,'W',$2,$3)", [
    id,
    `w-${id.slice(0, 12)}`,
    actor,
  ]);
  return id;
}

describe("workspace plan", () => {
  it("every workspace has a plan: 'basic' until billing sets another", async () => {
    expect(await readWorkspacePlan(app, await workspace())).toBe("basic");
  });

  it("the owner role sets it, with an audit row, and a repeat is a no-op", async () => {
    const ws = await workspace();
    expect(
      await setWorkspacePlan(admin, { workspaceId: ws, plan: "pro", actorUserId: actor }),
    ).toEqual({
      from: "basic",
      to: "pro",
    });
    expect(await readWorkspacePlan(app, ws)).toBe("pro");
    await setWorkspacePlan(admin, { workspaceId: ws, plan: "pro", actorUserId: actor });
    const log = await admin.query<{ meta: { from: string; to: string } }>(
      "select meta from audit_log where workspace_id = $1 and action = 'workspace.plan_changed'",
      [ws],
    );
    expect(log.rows.map((r) => r.meta)).toEqual([{ from: "basic", to: "pro" }]);
  });

  it("refuses a plan outside the list, in code and in the database", async () => {
    const ws = await workspace();
    await expect(
      setWorkspacePlan(admin, { workspaceId: ws, plan: "gold" as never }),
    ).rejects.toThrow();
    await expect(
      admin.query("update workspaces set plan = 'gold' where id = $1", [ws]),
    ).rejects.toThrow();
    await expect(
      setWorkspacePlan(admin, { workspaceId: randomUUID(), plan: "pro" }),
    ).rejects.toThrow();
  });

  it("a member (app role) cannot change or choose the plan, but can still rename", async () => {
    const ws = await workspace();
    const run = async (sql: string, params: unknown[]): Promise<string> => {
      const c = await app.connect();
      try {
        await c.query("begin");
        await c.query(
          "select set_config('app.user_id', $1, true), set_config('app.workspace_id', $2, true)",
          [actor, ws],
        );
        await c.query(sql, params);
        await c.query("commit");
        return "ok";
      } catch (error) {
        await c.query("rollback").catch(() => undefined);
        return (error as { code?: string }).code ?? "error";
      } finally {
        c.release();
      }
    };
    expect(await run("update workspaces set plan = 'agency' where id = $1", [ws])).toBe("42501");
    expect(
      await run(
        "insert into workspaces (name, slug, created_by, plan) values ('X', $1, $2, 'agency')",
        [`x-${ws.slice(0, 10)}`, actor],
      ),
    ).toBe("42501");
    expect(await run("update workspaces set name = 'Renamed' where id = $1", [ws])).toBe("ok");
    expect(await readWorkspacePlan(app, ws)).toBe("basic");
  });
});
