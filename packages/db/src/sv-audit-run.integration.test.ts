import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  ActiveRunExistsError,
  BadIdempotencyKeyError,
  SiteNotVerifiedError,
  createAuditRun,
} from "./sv-audit-run.js";
import {
  createMigratedDatabase,
  inTenant,
  startTestCluster,
  withClient,
  type TestCluster,
  type TestDatabase,
} from "./test-db.js";

// P1-01A: run creation as app_user on a real PostgreSQL, through the same RLS as the app.

let cluster: TestCluster;
let db: TestDatabase;
const ids = {
  owner: randomUUID(),
  admin: randomUUID(),
  member: randomUUID(),
  ownerB: randomUUID(),
  wsA: randomUUID(),
  wsB: randomUUID(),
  s1: randomUUID(),
  s2: randomUUID(),
  s3: randomUUID(),
  pending: randomUUID(),
  siteB: randomUUID(),
};
const key = (): string => `k-${randomUUID()}`;

interface Who {
  ws: string;
  user?: string;
}
type Q = Parameters<Parameters<typeof withClient>[1]>[0];
const as = <T>(who: Who, fn: (c: Q) => Promise<T>): Promise<T> =>
  withClient(db.user, (c) =>
    inTenant(
      c,
      who.user === undefined ? { workspaceId: who.ws } : { workspaceId: who.ws, userId: who.user },
      () => fn(c),
    ),
  );
const create = (who: Who, site: string, idempotencyKey = key()) =>
  as(who, (c) =>
    createAuditRun(c, {
      workspaceId: who.ws,
      siteId: site,
      requestedBy: who.user ?? ids.owner,
      idempotencyKey,
    }),
  );
const OWNER: Who = { ws: ids.wsA, user: ids.owner };
const count = async (site: string): Promise<number> =>
  withClient(db.admin, async (c) =>
    Number(
      (
        await c.query<{ n: string }>("select count(*) n from sv_audit_runs where site_id=$1", [
          site,
        ])
      ).rows[0]?.n,
    ),
  );
const finishAll = (site: string) =>
  as({ ws: ids.wsA }, (c) =>
    c.query(
      "update sv_audit_runs set status='canceled', finished_at=now() where site_id=$1 and status in ('queued','running')",
      [site],
    ),
  );

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  await withClient(db.admin, async (c) => {
    await c.query(
      "insert into users (id, email) values ($1,'o@example.test'), ($2,'a@example.test'), ($3,'m@example.test'), ($4,'ob@example.test')",
      [ids.owner, ids.admin, ids.member, ids.ownerB],
    );
    await c.query(
      "insert into workspaces (id, name, slug, created_by) values ($1,'A','run-a',$3), ($2,'B','run-b',$4)",
      [ids.wsA, ids.wsB, ids.owner, ids.ownerB],
    );
    await c.query(
      `insert into memberships (workspace_id, user_id, role) values
       ($1,$3,'owner'), ($1,$4,'admin'), ($1,$5,'member'), ($2,$6,'owner')`,
      [ids.wsA, ids.wsB, ids.owner, ids.admin, ids.member, ids.ownerB],
    );
    await c.query(
      `insert into sv_sites (id, workspace_id, domain, display_name, created_by, status, verified_at) values
       ($1,$6,'s1.example.test','S','${ids.owner}','verified', now()),
       ($2,$6,'s2.example.test','S','${ids.owner}','verified', now()),
       ($3,$6,'s3.example.test','S','${ids.owner}','verified', now()),
       ($4,$6,'p.example.test','P','${ids.owner}','pending', null),
       ($5,$7,'b.example.test','B','${ids.ownerB}','verified', now())`,
      [ids.s1, ids.s2, ids.s3, ids.pending, ids.siteB, ids.wsA, ids.wsB],
    );
  });
}, 120_000);
afterAll(async () => {
  await db.drop();
  await cluster.stop();
});

describe("createAuditRun", () => {
  it("owner and admin create a queued run on a verified site and an audit row is written", async () => {
    const a = await create(OWNER, ids.s1);
    expect(a).toMatchObject({ status: "queued", created: true });
    await finishAll(ids.s1);
    const b = await create({ ws: ids.wsA, user: ids.admin }, ids.s1);
    expect(b.created).toBe(true);
    await finishAll(ids.s1);
    const rows = await withClient(db.admin, (c) =>
      c.query<{ actor_user_id: string; meta: unknown }>(
        "select actor_user_id, action, target_id, meta from audit_log where action='audit.run_requested' and target_id=$1",
        [a.runId],
      ),
    );
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0]?.actor_user_id).toBe(ids.owner);
    expect(rows.rows[0]?.meta).toEqual({ site_id: ids.s1 });
    expect(JSON.stringify(rows.rows[0])).not.toContain("example.test");
  });
  it("a plain member is refused by the database (RLS)", async () => {
    await expect(create({ ws: ids.wsA, user: ids.member }, ids.s2)).rejects.toMatchObject({
      code: "42501",
    });
    expect(await count(ids.s2)).toBe(0);
  });
  it("a pending site, an unknown site and another workspace's site give site_not_verified and no run", async () => {
    await expect(create(OWNER, ids.pending)).rejects.toBeInstanceOf(SiteNotVerifiedError);
    await expect(create(OWNER, randomUUID())).rejects.toBeInstanceOf(SiteNotVerifiedError);
    await expect(create(OWNER, ids.siteB)).rejects.toBeInstanceOf(SiteNotVerifiedError);
    await expect(create({ ws: ids.wsB, user: ids.ownerB }, ids.s2)).rejects.toBeInstanceOf(
      SiteNotVerifiedError,
    );
    expect(await count(ids.pending)).toBe(0);
    expect(await count(ids.siteB)).toBe(0);
    expect(await count(ids.s2)).toBe(0);
  });
  it("a user of workspace B cannot create a run in workspace A by naming it", async () => {
    await expect(create({ ws: ids.wsA, user: ids.ownerB }, ids.s2)).rejects.toMatchObject({
      code: "42501",
    });
    expect(await count(ids.s2)).toBe(0);
  });
  it("the same key twice returns the same run and writes one run and one audit row", async () => {
    const k = key();
    const first = await create(OWNER, ids.s2, k);
    const second = await create(OWNER, ids.s2, k);
    expect(second).toEqual({ runId: first.runId, status: "queued", created: false });
    expect(await count(ids.s2)).toBe(1);
    const audit = await withClient(db.admin, (c) =>
      c.query<{ n: string }>("select count(*) n from audit_log where target_id=$1", [first.runId]),
    );
    expect(Number(audit.rows[0]?.n)).toBe(1);
    // A replay still works after the run finished.
    await finishAll(ids.s2);
    expect((await create(OWNER, ids.s2, k)).runId).toBe(first.runId);
  });
  it("a second run while one is active is refused; after it ends a new one is allowed", async () => {
    await create(OWNER, ids.s3);
    await expect(create(OWNER, ids.s3)).rejects.toBeInstanceOf(ActiveRunExistsError);
    expect(await count(ids.s3)).toBe(1);
    await finishAll(ids.s3);
    expect((await create(OWNER, ids.s3)).created).toBe(true);
    await finishAll(ids.s3);
  });
  it("the same key on another site is a different run", async () => {
    const k = key();
    const a = await create(OWNER, ids.s1, k);
    const b = await create(OWNER, ids.s2, k);
    expect(a.runId).not.toBe(b.runId);
    await finishAll(ids.s1);
    await finishAll(ids.s2);
  });
  it("race: many different requests for one site leave exactly one active run", async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, () => create(OWNER, ids.s1)),
    );
    const ok = results.filter((r) => r.status === "fulfilled");
    const refused = results.filter(
      (r) => r.status === "rejected" && r.reason instanceof ActiveRunExistsError,
    );
    expect(ok).toHaveLength(1);
    expect(refused).toHaveLength(9);
    const active = await withClient(db.admin, (c) =>
      c.query<{ n: string }>(
        "select count(*) n from sv_audit_runs where site_id=$1 and status in ('queued','running')",
        [ids.s1],
      ),
    );
    expect(Number(active.rows[0]?.n)).toBe(1);
    await finishAll(ids.s1);
  });
  it("race: the same key sent many times at once gives one run and replays for the rest", async () => {
    const k = key();
    const results = await Promise.all(Array.from({ length: 10 }, () => create(OWNER, ids.s2, k)));
    expect(new Set(results.map((r) => r.runId)).size).toBe(1);
    expect(results.filter((r) => r.created)).toHaveLength(1);
    await finishAll(ids.s2);
  });
  it("race, repeated: identical keys at once never surface ActiveRunExistsError", async () => {
    for (let round = 0; round < 40; round++) {
      const k = key();
      const results = await Promise.all(Array.from({ length: 12 }, () => create(OWNER, ids.s2, k)));
      expect(new Set(results.map((r) => r.runId)).size).toBe(1);
      expect(results.filter((r) => r.created)).toHaveLength(1);
      await finishAll(ids.s2);
    }
  }, 30_000);
  it("a badly formed key is refused before the database", async () => {
    for (const bad of ["", "short", "has space in it", "x".repeat(101), "semi;colon-key"]) {
      await expect(create(OWNER, ids.s1, bad)).rejects.toBeInstanceOf(BadIdempotencyKeyError);
    }
  });
  it("the key cannot be changed afterwards, and a direct bad key is refused by the table", async () => {
    const r = await create(OWNER, ids.s1);
    await expect(
      as({ ws: ids.wsA }, (c) =>
        c.query("update sv_audit_runs set idempotency_key='changed-key-1' where id=$1", [r.runId]),
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await finishAll(ids.s1);
    await expect(
      as(OWNER, (c) =>
        c.query(
          "insert into sv_audit_runs (workspace_id, site_id, idempotency_key) values ($1,$2,'bad key!')",
          [ids.wsA, ids.s1],
        ),
      ),
    ).rejects.toMatchObject({ code: "23514" });
  });
});
