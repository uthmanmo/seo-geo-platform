import { randomBytes, randomUUID } from "node:crypto";
import {
  isAcceptedProofSnapshotCurrentFixture,
  readAcceptedProofSnapshotFixture,
} from "./ownership-proof-snapshot.fixture.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  recordVerification,
  startVerification,
  type VerificationMethod,
} from "./sv-verification.js";
import {
  createMigratedDatabase,
  inTenant,
  startTestCluster,
  withClient,
  type TestCluster,
  type TestDatabase,
} from "./test-db.js";

// Z1.2: recording the state of a site ownership check, as app_user, on real PostgreSQL.

let cluster: TestCluster;
let db: TestDatabase;
const ids = {
  ownerA: randomUUID(),
  member: randomUUID(),
  ownerB: randomUUID(),
  wsA: randomUUID(),
  wsB: randomUUID(),
  siteA: randomUUID(),
  siteB: randomUUID(),
  siteA2: randomUUID(),
};
const NOW = new Date("2026-12-05T10:00:00Z");
const token = () => randomBytes(32).toString("base64url");

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  await withClient(db.admin, async (c) => {
    await c.query(
      "insert into users (id, email) values ($1,'oa@example.test'), ($2,'m@example.test'), ($3,'ob@example.test')",
      [ids.ownerA, ids.member, ids.ownerB],
    );
    await c.query(
      "insert into workspaces (id, name, slug, created_by) values ($1,'A','ver-a',$3), ($2,'B','ver-b',$4)",
      [ids.wsA, ids.wsB, ids.ownerA, ids.ownerB],
    );
    await c.query(
      "insert into memberships (workspace_id, user_id, role) values ($1,$3,'owner'), ($1,$4,'member'), ($2,$5,'owner')",
      [ids.wsA, ids.wsB, ids.ownerA, ids.member, ids.ownerB],
    );
    await c.query(
      `insert into sv_sites (id, workspace_id, domain, display_name, created_by) values
       ($1,$4,'shared.example.test','A',$6), ($2,$5,'shared.example.test','B',$7), ($3,$4,'second.example.test','A2',$6)`,
      [ids.siteA, ids.siteB, ids.siteA2, ids.wsA, ids.wsB, ids.ownerA, ids.ownerB],
    );
  });
}, 120_000);
afterAll(async () => {
  await db.drop();
  await cluster.stop();
});

interface Who {
  ws: string;
  user?: string;
}
const run = <T>(
  who: Who,
  fn: (q: Parameters<typeof startVerification>[0]) => Promise<T>,
): Promise<T> =>
  withClient(db.user, (c) =>
    inTenant(
      c,
      who.user === undefined ? { workspaceId: who.ws } : { workspaceId: who.ws, userId: who.user },
      () => fn(c),
    ),
  );
const A = { ws: ids.wsA, user: ids.ownerA };
const B = { ws: ids.wsB, user: ids.ownerB };
const M = { ws: ids.wsA, user: ids.member };
const JOB = { ws: ids.wsA };

const start = (who: Who, siteId: string, method: VerificationMethod = "dns_txt", ttlHours = 168) =>
  run(who, (q) =>
    startVerification(q, {
      workspaceId: who.ws,
      siteId,
      method,
      token: token(),
      ttlHours,
      now: NOW,
    }),
  );
const record = (
  who: Who,
  verificationId: string,
  outcome: { ok: true } | { ok: false; code: string },
) => run(who, (q) => recordVerification(q, { verificationId, outcome, now: NOW }));
const state = (siteId: string) =>
  withClient(db.admin, async (c) => {
    const r = await c.query<{ status: string; verified_at: Date | null }>(
      "select status, verified_at from sv_sites where id = $1",
      [siteId],
    );
    return r.rows[0];
  });
async function code(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return "ok";
  } catch (error) {
    return (error as { code?: string }).code ?? (error as Error).message;
  }
}

describe("start", () => {
  it("stores the token, the method and an expiry of now plus the ttl", async () => {
    const v = await start(A, ids.siteA, "html_file", 24);
    expect(v.expiresAt.toISOString()).toBe("2026-12-06T10:00:00.000Z");
    const row = await withClient(
      db.admin,
      async (c) =>
        (
          await c.query<{ status: string; method: string }>(
            "select status, method from sv_site_verifications where id=$1",
            [v.id],
          )
        ).rows[0],
    );
    expect(row?.status).toBe("pending");
    expect(row?.method).toBe("html_file");
  });
  it("refuses a bad ttl, a bad token, a member, and a site of another workspace", async () => {
    await expect(start(A, ids.siteA, "dns_txt", 0)).rejects.toThrow(/ttl/);
    expect(
      await code(
        run(A, (q) =>
          startVerification(q, {
            workspaceId: ids.wsA,
            siteId: ids.siteA,
            method: "dns_txt",
            token: "short",
            ttlHours: 1,
            now: NOW,
          }),
        ),
      ),
    ).toBe("23514");
    expect(await code(start(M, ids.siteA))).toBe("42501");
    expect(await code(start(A, ids.siteB))).toBe("23503");
  });
});

describe("record", () => {
  it("success marks the verification and the site verified", async () => {
    const v = await start(A, ids.siteA2);
    expect(await record(A, v.id, { ok: true })).toBe("verified");
    const s = await state(ids.siteA2);
    expect(s?.status).toBe("verified");
    expect(s?.verified_at?.toISOString()).toBe(NOW.toISOString());
  });

  it("a failure is recorded with its code, the site stays pending, and a final row cannot be recorded again", async () => {
    const site = randomUUID();
    await withClient(db.admin, (c) =>
      c.query(
        "insert into sv_sites (id, workspace_id, domain, display_name, created_by) values ($1,$2,'fail.example.test','F',$3)",
        [site, ids.wsA, ids.ownerA],
      ),
    );
    const v = await start(A, site);
    expect(await record(A, v.id, { ok: false, code: "mismatch" })).toBe("failed");
    expect((await state(site))?.status).toBe("pending");
    await expect(record(A, v.id, { ok: true })).rejects.toThrow(/final/);
    const row = await withClient(
      db.admin,
      async (c) =>
        (
          await c.query<{ status: string; failure_code: string }>(
            "select status, failure_code from sv_site_verifications where id=$1",
            [v.id],
          )
        ).rows[0],
    );
    expect(row).toEqual({ status: "failed", failure_code: "mismatch" });
  });

  it("an expired outcome sets status expired", async () => {
    const site = randomUUID();
    await withClient(db.admin, (c) =>
      c.query(
        "insert into sv_sites (id, workspace_id, domain, display_name, created_by) values ($1,$2,'exp.example.test','E',$3)",
        [site, ids.wsA, ids.ownerA],
      ),
    );
    const v = await start(A, site);
    expect(await record(A, v.id, { ok: false, code: "expired" })).toBe("expired");
  });

  it("another workspace cannot verify the same domain once one has: recorded as domain_already_verified", async () => {
    const first = await start(A, ids.siteA);
    expect(await record(A, first.id, { ok: true })).toBe("verified");
    const second = await start(B, ids.siteB);
    expect(await record(B, second.id, { ok: true })).toBe("domain_already_verified");
    expect((await state(ids.siteB))?.status).toBe("pending");
    const row = await withClient(
      db.admin,
      async (c) =>
        (
          await c.query<{ status: string; failure_code: string }>(
            "select status, failure_code from sv_site_verifications where id=$1",
            [second.id],
          )
        ).rows[0],
    );
    expect(row).toEqual({ status: "failed", failure_code: "domain_already_verified" });
  });

  it("a plain member cannot record a result, and cannot flip a row to verified by SQL", async () => {
    const site = randomUUID();
    await withClient(db.admin, (c) =>
      c.query(
        "insert into sv_sites (id, workspace_id, domain, display_name, created_by) values ($1,$2,'mem.example.test','M',$3)",
        [site, ids.wsA, ids.ownerA],
      ),
    );
    const v = await start(A, site);
    await expect(record(M, v.id, { ok: true })).rejects.toThrow();
    const direct = await run(M, (q) =>
      q.query("update sv_site_verifications set status='verified', verified_at=now() where id=$1", [
        v.id,
      ]),
    );
    expect(direct.rowCount).toBe(0);
    const row = await withClient(
      db.admin,
      async (c) =>
        (
          await c.query<{ status: string }>(
            "select status from sv_site_verifications where id=$1",
            [v.id],
          )
        ).rows[0],
    );
    expect(row?.status).toBe("pending");
  });

  it("another workspace cannot record a verification it does not own; the job can", async () => {
    const site = randomUUID();
    await withClient(db.admin, (c) =>
      c.query(
        "insert into sv_sites (id, workspace_id, domain, display_name, created_by) values ($1,$2,'job.example.test','J',$3)",
        [site, ids.wsA, ids.ownerA],
      ),
    );
    const v = await start(A, site);
    await expect(record(B, v.id, { ok: true })).rejects.toThrow(/not found/);
    expect(await record(JOB, v.id, { ok: true })).toBe("verified");
  });
});

describe("migration 0016 rules", () => {
  it("a site cannot be an IP address", async () => {
    for (const domain of ["127.0.0.1", "10.0.0.1", "a.b.123"]) {
      expect(
        await code(
          withClient(db.admin, (c) =>
            c.query(
              "insert into sv_sites (workspace_id, domain, display_name, created_by) values ($1,$2,'ip',$3)",
              [ids.wsA, domain, ids.ownerA],
            ),
          ),
        ),
        domain,
      ).toBe("23514");
    }
  });
});

describe("offline accepted-proof snapshot", () => {
  it("refuses an old observation after a newer successful verification is stored", async () => {
    const siteId = randomUUID();
    const scope = { workspaceId: ids.wsA, siteId };
    await withClient(db.admin, (c) =>
      c.query(
        "insert into sv_sites (id,workspace_id,domain,display_name,created_by) values ($1,$2,'new-proof.example.test','New proof',$3)",
        [siteId, ids.wsA, ids.ownerA],
      ),
    );
    const first = await start(A, siteId);
    expect(await record(A, first.id, { ok: true })).toBe("verified");
    const read = () =>
      run(A, (q) => readAcceptedProofSnapshotFixture(q, scope.workspaceId, siteId));
    const observed = await read();
    if (observed === null) throw new Error("Missing accepted fixture proof");
    const current = (proof: typeof observed) =>
      run(A, (q) => isAcceptedProofSnapshotCurrentFixture(q, scope, proof));
    expect(await current(observed)).toBe(true);
    const newer = new Date(NOW.getTime() + 60_000);
    const successor = await withClient(db.admin, async (c) => {
      // Seed an already accepted successor in the isolated database. No live recheck or write path.
      await c.query("begin");
      const { rows } = await c.query<{ id: string }>(
        "insert into sv_site_verifications (workspace_id,site_id,method,token,status,expires_at,verified_at) values ($1,$2,'dns_txt',$3,'verified',$4,$5) returning id",
        [ids.wsA, siteId, token(), first.expiresAt, newer],
      );
      await c.query("update sv_sites set verified_at=$1 where id=$2 and workspace_id=$3", [
        newer,
        siteId,
        ids.wsA,
      ]);
      await c.query("commit");
      return rows[0]?.id;
    });
    expect(await current(observed)).toBe(false);
    expect(await current({ ...observed, verifiedAt: newer })).toBe(false);
    expect(await read()).toEqual({ verificationId: successor, verifiedAt: newer });
    expect(await state(siteId)).toEqual({ status: "verified", verified_at: newer });
  });

  it("refuses a stale conditional update after blocking on a concurrent fresh proof", async () => {
    const siteId = randomUUID();
    const newer = new Date(NOW.getTime() + 25 * 3_600_000);
    await withClient(db.admin, (c) =>
      c.query(
        "insert into sv_sites (id,workspace_id,domain,display_name,created_by) values ($1,$2,'loss-race.example.test','Loss race',$3)",
        [siteId, ids.wsA, ids.ownerA],
      ),
    );
    const first = await start(A, siteId);
    expect(await record(A, first.id, { ok: true })).toBe("verified");
    const next = await start(A, siteId);
    const expected = await run(A, (q) => readAcceptedProofSnapshotFixture(q, ids.wsA, siteId));
    expect(expected).toEqual({ verificationId: first.id, verifiedAt: NOW });
    if (expected === null) throw new Error("Missing accepted proof");

    // Test-only mutation. `pending` is a sentinel permitted by this schema, not a product decision.
    // The target-row timestamp must be in the UPDATE predicate, not just a prior SELECT or subquery.
    const applySyntheticLoss = (q: Parameters<typeof recordVerification>[0]) =>
      q.query(
        `update sv_sites s set status = 'pending', verified_at = null
          where s.workspace_id = $1 and s.id = $2 and s.status = 'verified'
            and s.archived_at is null and s.verified_at = $4
            and exists (select 1 from sv_site_verifications v
              where v.workspace_id = $1 and v.site_id = $2 and v.id = $3
                and v.verified_at = $4 and v.status = 'verified')`,
        [ids.wsA, siteId, expected.verificationId, expected.verifiedAt],
      );

    await run(A, async (q) => {
      // Positive control: the same statement can update the current proof. Roll back the sentinel.
      await q.query("savepoint loss_control");
      expect((await applySyntheticLoss(q)).rowCount).toBe(1);
      await q.query("rollback to savepoint loss_control");
    });

    const ctx = { workspaceId: ids.wsA, userId: ids.ownerA };
    await withClient(db.user, async (loss) => {
      const waiterPid = (await loss.query<{ pid: number }>("select pg_backend_pid() as pid"))
        .rows[0]?.pid;
      let pending: ReturnType<typeof applySyntheticLoss> | undefined;
      try {
        await run(A, async (fresh) => {
          const blockerPid = (await fresh.query("select pg_backend_pid() as pid")).rows[0]?.pid;
          // Synthetic acceptance shares the site row lock and advances its accepted-proof timestamp.
          expect(
            (
              await fresh.query(
                "update sv_sites set verified_at=$1 where workspace_id=$2 and id=$3 returning id",
                [newer, ids.wsA, siteId],
              )
            ).rowCount,
          ).toBe(1);
          expect(
            (
              await fresh.query(
                "update sv_site_verifications set status='verified', verified_at=$1 where id=$2 returning id",
                [newer, next.id],
              )
            ).rowCount,
          ).toBe(1);

          await loss.query("begin isolation level read committed");
          await loss.query("set local statement_timeout = '5s'");
          await loss.query(
            "select set_config('app.workspace_id',$1,true),set_config('app.user_id',$2,true)",
            [ctx.workspaceId, ctx.userId],
          );
          pending = applySyntheticLoss(loss);
          // Attach a handler while the query waits; any error still propagates below.
          void pending.catch(() => undefined);
          await expect
            .poll(
              async () => {
                const { rows } = await fresh.query(
                  "select $1::int = any(pg_blocking_pids($2)) as blocked",
                  [blockerPid, waiterPid],
                );
                return rows[0]?.blocked;
              },
              { timeout: 2000 },
            )
            .toBe(true);
        });
        if (pending === undefined) throw new Error("Conditional update did not start");
        expect((await pending).rowCount).toBe(0);
        await loss.query("commit");
      } finally {
        await loss.query("rollback");
      }
    });
    expect(await state(siteId)).toEqual({ status: "verified", verified_at: newer });
    expect(await run(A, (q) => readAcceptedProofSnapshotFixture(q, ids.wsA, siteId))).toEqual({
      verificationId: next.id,
      verifiedAt: newer,
    });
  }, 12_000);

  it("matches the exact accepted proof, not a newer challenge, and refuses ambiguity or the wrong tenant", async () => {
    const site = randomUUID();
    await withClient(db.admin, (c) =>
      c.query(
        "insert into sv_sites (id,workspace_id,domain,display_name,created_by) values ($1,$2,'snapshot.example.test','Snapshot',$3)",
        [site, ids.wsA, ids.ownerA],
      ),
    );
    const read = (who: Who) => run(who, (q) => readAcceptedProofSnapshotFixture(q, ids.wsA, site));
    expect(await read(A)).toBeNull();
    const accepted = await start(A, site);
    expect(await record(A, accepted.id, { ok: true })).toBe("verified");
    await run(A, (q) =>
      startVerification(q, {
        workspaceId: ids.wsA,
        siteId: site,
        method: "html_file",
        token: token(),
        ttlHours: 1,
        now: new Date(NOW.getTime() + 60_000),
      }),
    );
    expect(await read(A)).toEqual({ verificationId: accepted.id, verifiedAt: NOW });
    expect(await read(B)).toBeNull();
    await withClient(db.admin, (c) =>
      c.query(
        "insert into sv_site_verifications (workspace_id,site_id,method,token,status,expires_at,verified_at) values ($1,$2,'dns_txt',$3,'verified',$4,$5)",
        [ids.wsA, site, token(), accepted.expiresAt, NOW],
      ),
    );
    expect(await read(A)).toBeNull();
  });
});
