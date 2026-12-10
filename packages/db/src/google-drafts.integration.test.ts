import { createHash, randomUUID } from "node:crypto";
import { createGoogleDraftStore } from "./google-drafts.js";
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
      "insert into sessions (id,user_id,token_hash,expires_at) values ($1,$2,'draft-fixture-hash',now()+interval '1 hour')",
      [ids.session, ids.a],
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

const sealed = "enc:v1:11111111:opaque-fixture:encrypted-fixture";
const binding = {
  workspaceId: ids.wa,
  siteId: ids.site,
  actorId: ids.a,
  sessionId: ids.session,
  provider: "gsc",
} as const;
const store = createGoogleDraftStore((b, fn) =>
  withClient(database().user, (c) =>
    inTenant(c, { workspaceId: b.workspaceId, userId: b.actorId }, () => fn(c)),
  ),
);
const payload = () => ({ encryptedGrant: sealed, ticket: sealed, expiresAt: Date.now() + 240_000 });

describe("private Google selection drafts", () => {
  it("keeps a write-once opaque handle tenant, actor, provider and session scoped", async () => {
    const handle = "a".repeat(43);
    const draft = payload();
    await store.save(handle, draft, binding);
    await expect(store.save(handle, payload(), binding)).rejects.toThrow("draft_save_failed");
    await expect(store.load(handle, binding)).resolves.toEqual(draft);
    for (const attempt of [
      { sessionId: randomUUID() },
      { provider: "ga4" as const },
      { actorId: ids.viewer },
      { workspaceId: ids.wb, actorId: ids.b },
    ]) {
      await expect(store.load(handle, { ...binding, ...attempt })).resolves.toBeNull();
    }
  });
  it("enforces absolute expiry, manager context, and live session at the database", async () => {
    await expect(
      store.save("b".repeat(43), { ...payload(), expiresAt: Date.now() - 1 }, binding),
    ).rejects.toThrow("draft_save_failed");
    await expect(
      store.save("b".repeat(43), { ...payload(), expiresAt: Date.now() + 360_000 }, binding),
    ).rejects.toThrow("draft_save_failed");
    await expect(
      store.save("b".repeat(43), payload(), { ...binding, actorId: ids.viewer }),
    ).rejects.toThrow("draft_save_failed");
    await expect(
      store.save("b".repeat(43), payload(), { ...binding, sessionId: randomUUID() }),
    ).rejects.toThrow("draft_save_failed");
  });
  it("hides stored drafts after their expiry or session revocation", async () => {
    const expired = "c".repeat(43);
    const active = "d".repeat(43);
    await store.save(active, payload(), binding);
    await withClient(database().admin, async (c) => {
      await c.query(
        `insert into sv_google_selection_drafts (workspace_id,site_id,actor_id,session_id,provider,handle_digest,sealed_grant,sealed_ticket,created_at,expires_at)
          values($1,$2,$3,$4,'gsc',$5,$6,$6,now()-interval '5 minutes',now()-interval '1 minute')`,
        [
          ids.wa,
          ids.site,
          ids.a,
          ids.session,
          createHash("sha256").update(expired).digest("base64url"),
          sealed,
        ],
      );
    });
    expect(await store.load(expired, binding)).toBeNull();
    expect(await store.load(active, binding)).not.toBeNull();
    await withClient(database().admin, (c) =>
      c.query("update sessions set revoked_at=now() where id=$1", [ids.session]),
    );
    expect(await store.load(active, binding)).toBeNull();
  });
  it("does not grant update, delete or truncate rights", async () => {
    await withClient(database().user, async (c) => {
      for (const privilege of ["UPDATE", "DELETE", "TRUNCATE"]) {
        const r = await c.query<{ allowed: boolean }>(
          "select has_table_privilege(current_user,'sv_google_selection_drafts',$1) as allowed",
          [privilege],
        );
        expect(r.rows[0]?.allowed).toBe(false);
      }
    });
  });
});
