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

const ids = {
  a: randomUUID(),
  b: randomUUID(),
  viewer: randomUUID(),
  wa: randomUUID(),
  wb: randomUUID(),
  site: randomUUID(),
  session: randomUUID(),
};
const ctx = { userId: ids.a, workspaceId: ids.wa };
let cluster: TestCluster | undefined;
let testDatabase: TestDatabase | undefined;
function database(): TestDatabase {
  if (testDatabase === undefined) throw new Error("test database not initialized");
  return testDatabase;
}

beforeAll(async () => {
  cluster = await startTestCluster();
  const db = await createMigratedDatabase(cluster);
  testDatabase = db;
  await withClient(db.admin, async (c) => {
    await c.query(
      "insert into users (id,email) values ($1,'manager@example.test'),($2,'other@example.test'),($3,'viewer@example.test')",
      [ids.a, ids.b, ids.viewer],
    );
    await c.query(
      "insert into workspaces (id,name,slug,created_by) values ($1,'A','tenant-a',$3),($2,'B','tenant-b',$4)",
      [ids.wa, ids.wb, ids.a, ids.b],
    );
    await c.query(
      "insert into memberships (workspace_id,user_id,role) values ($1,$2,'owner'),($1,$3,'viewer'),($4,$5,'owner')",
      [ids.wa, ids.a, ids.viewer, ids.wb, ids.b],
    );
    await c.query(
      "insert into sv_sites (id,workspace_id,domain,display_name,status,verified_at,created_by) values ($1,$2,'example.test','A','verified',now(),$3)",
      [ids.site, ids.wa, ids.a],
    );
  });
}, 120_000);

afterAll(async () => {
  await testDatabase?.drop();
  await cluster?.stop();
});

const fixtureValue = "enc:v1:11111111:opaque-fixture:encrypted-fixture";
function insert(state: string) {
  return withClient(database().user, (c) =>
    inTenant(c, ctx, () =>
      c.query(
        `insert into sv_google_pending (workspace_id, site_id, actor_id, session_id, provider, state_digest, sealed_verifier, expires_at) values ($1,$2,$3,$4,'gsc',$5,$6,now()+interval '4 minutes')`,
        [ids.wa, ids.site, ids.a, ids.session, state, fixtureValue],
      ),
    ),
  );
}

const take = (state: string, sessionId = ids.session, provider = "gsc") =>
  withClient(database().user, (c) =>
    inTenant(c, ctx, () =>
      c.query<{ sealed_verifier: string }>(
        `update sv_google_pending set consumed_at = now() where state_digest=$1 and workspace_id=$2 and site_id=$3 and actor_id=$4 and session_id=$5 and provider=$6 and consumed_at is null and expires_at>now() returning sealed_verifier`,
        [state, ids.wa, ids.site, ids.a, sessionId, provider],
      ),
    ),
  );

describe("Google OAuth pending store", () => {
  it("can consume only the bound state once across concurrent callbacks", async () => {
    const state = "a".repeat(43);
    await insert(state);
    expect((await take(state, randomUUID())).rowCount).toBe(0);
    expect((await take(state, ids.session, "ga4")).rowCount).toBe(0);
    const replies = await Promise.all([take(state), take(state)]);
    expect(replies.flatMap((result) => result.rows)).toEqual([{ sealed_verifier: fixtureValue }]);
    expect((await take(state)).rowCount).toBe(0);
  });

  it("does not let an ordinary actor handle an expired pending state", async () => {
    const state = "c".repeat(43);
    await withClient(database().admin, (c) =>
      c.query(
        `insert into sv_google_pending (workspace_id,site_id,actor_id,session_id,provider,state_digest,sealed_verifier,created_at,expires_at)
       values ($1,$2,$3,$4,'gsc',$5,$6,now()-interval '5 minutes',now()-interval '1 minute')`,
        [ids.wa, ids.site, ids.a, ids.session, state, fixtureValue],
      ),
    );
    expect((await take(state)).rowCount).toBe(0);
  });

  it("keeps OAuth artifacts out of viewers, other tenants, and missing-actor contexts", async () => {
    const state = "b".repeat(43);
    await insert(state);
    for (const outside of [
      { workspaceId: ids.wa, userId: ids.viewer },
      { workspaceId: ids.wb, userId: ids.b },
      { workspaceId: ids.wa },
      { userId: ids.a },
      { workspaceId: ids.wa, userId: ids.b },
    ]) {
      await withClient(database().user, (c) =>
        inTenant(c, outside, async () => {
          expect(
            (
              await c.query("select sealed_verifier from sv_google_pending where state_digest=$1", [
                state,
              ])
            ).rowCount,
          ).toBe(0);
          expect(
            (
              await c.query(
                "update sv_google_pending set consumed_at=now() where state_digest=$1",
                [state],
              )
            ).rowCount,
          ).toBe(0);
        }),
      );
    }
    await withClient(database().user, async (c) => {
      const r = await c.query<{ allowed: boolean }>(
        "select has_table_privilege(current_user,'sv_google_pending','DELETE,TRUNCATE') as allowed",
      );
      expect(r.rows[0]?.allowed).toBe(false);
    });
  });
});
