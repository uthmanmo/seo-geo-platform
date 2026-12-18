import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMigratedDatabase,
  startTestCluster,
  withClient,
  type TestCluster,
  type TestDatabase,
} from "@seo-geo/db/test-db";
import { runSiteCheck } from "./sites-service";

// Z3.2: the refusals of the ownership check run before any network call, so these tests touch no
// network. A check that would reach the network (verifier) is covered by the core tests.

let cluster: TestCluster;
let db: TestDatabase;
let pool: pg.Pool;
const ids = {
  owner: randomUUID(),
  viewer: randomUUID(),
  ws: randomUUID(),
  site: randomUUID(),
  ver: randomUUID(),
};

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  pool = new pg.Pool({ ...db.user, max: 2 });
  await withClient(db.admin, async (c) => {
    await c.query(
      "insert into users (id, email) values ($1,'o@example.test'), ($2,'v@example.test')",
      [ids.owner, ids.viewer],
    );
    await c.query(
      "insert into workspaces (id, name, slug, created_by) values ($1,'A','web-sites',$2)",
      [ids.ws, ids.owner],
    );
    await c.query(
      "insert into memberships (workspace_id, user_id, role) values ($1,$2,'owner'), ($1,$3,'viewer')",
      [ids.ws, ids.owner, ids.viewer],
    );
    await c.query(
      "insert into sv_sites (id, workspace_id, domain, display_name, created_by) values ($1,$2,'a.example.test','A',$3)",
      [ids.site, ids.ws, ids.owner],
    );
    await c.query(
      "insert into sv_site_verifications (id, workspace_id, site_id, method, token, expires_at) values ($1,$2,$3,'dns_txt',$4, now() + interval '1 day')",
      [ids.ver, ids.ws, ids.site, "a".repeat(43)],
    );
  });
}, 120_000);
afterAll(async () => {
  await pool.end();
  await db.drop();
  await cluster.stop();
});

describe("runSiteCheck refusals (no network)", () => {
  it("a viewer is refused", async () => {
    expect(await runSiteCheck(ids.viewer, ids.ws, ids.site, ids.ver, pool)).toEqual({
      ok: false,
      error: "forbidden",
    });
  });
  it("a stranger to the workspace is refused", async () => {
    expect(await runSiteCheck(randomUUID(), ids.ws, ids.site, ids.ver, pool)).toEqual({
      ok: false,
      error: "forbidden",
    });
  });
  it("an unknown verification id is not found", async () => {
    expect(await runSiteCheck(ids.owner, ids.ws, ids.site, randomUUID(), pool)).toEqual({
      ok: false,
      error: "not_found",
    });
  });
  it("a verification of another workspace is not found", async () => {
    const other = randomUUID();
    await withClient(db.admin, async (c) => {
      await c.query(
        "insert into workspaces (id, name, slug, created_by) values ($1,'B','web-sites-b',$2)",
        [other, ids.owner],
      );
      await c.query(
        "insert into memberships (workspace_id, user_id, role) values ($1,$2,'owner')",
        [other, ids.owner],
      );
    });
    expect(await runSiteCheck(ids.owner, other, ids.site, ids.ver, pool)).toEqual({
      ok: false,
      error: "not_found",
    });
  });
});
