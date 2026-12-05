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

// Z0.4: source license register (global, read-only) and provenance labels (per workspace, append-only).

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
  licenseId: randomUUID(),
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
      "insert into workspaces (id, name, slug, created_by) values ($1,'A','svv-a',$3), ($2,'B','svv-b',$4)",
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
      "insert into sv_source_licenses (id, source_key, display_name) values ($1,'fake_source','Fake source')",
      [ids.licenseId],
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

const label = (who: Who, over: Record<string, unknown> = {}) => {
  const v = {
    workspace_id: who.ws,
    site_id: null,
    provider_id: "fake_serp",
    source_license_id: null,
    subject_table: "sv_rank_checks",
    subject_id: randomUUID(),
    method: "self_hosted",
    free_tier: "F0",
    precision: "proxy",
    fetched_at: "2026-12-05T00:00:00Z",
    ...over,
  };
  const cols = Object.keys(v);
  return run(who, (c) =>
    c.query(
      `insert into sv_data_provenance (${cols.join(",")}) values (${cols.map((_, i) => `$${String(i + 1)}`).join(",")})`,
      Object.values(v),
    ),
  );
};

describe("sv_source_licenses", () => {
  it("is readable and not writable by app_user", async () => {
    expect(
      (await run(A(ids.member), (c) => c.query("select * from sv_source_licenses"))).rowCount,
    ).toBe(1);
    for (const sql of [
      "insert into sv_source_licenses (source_key, display_name) values ('x_src','X')",
      "update sv_source_licenses set risk = 'R0', commercial_use = 'allowed'",
      "delete from sv_source_licenses",
    ]) {
      expect(await code(run(A(ids.owner), (c) => c.query(sql))), sql).toBe("42501");
    }
  });

  it("defaults to the highest risk and unknown commercial use", async () => {
    const r = await run(A(ids.member), (c) =>
      c.query<{ risk: string; commercial_use: string }>(
        "select risk, commercial_use from sv_source_licenses",
      ),
    );
    expect(r.rows[0]).toEqual({ risk: "R3", commercial_use: "unknown" });
  });

  it("a source cannot be allowed or R0 without a reviewer and a verification date (admin connection)", async () => {
    const ins = (key: string, column: string, value: string) =>
      withClient(db.admin, (c) =>
        c.query(
          `insert into sv_source_licenses (source_key, display_name, ${column}) values ($1,'X',$2)`,
          [key, value],
        ),
      );
    expect(await code(ins("a_one", "commercial_use", "allowed"))).toBe("23514");
    expect(await code(ins("a_two", "risk", "R0"))).toBe("23514");
    expect(
      await code(
        withClient(db.admin, (c) =>
          c.query(
            "insert into sv_source_licenses (source_key, display_name, commercial_use, risk, last_verified_at, reviewer) values ('a_ok','X','allowed','R0','2026-12-05','reviewer')",
          ),
        ),
      ),
    ).toBe("ok");
    expect(await code(ins("a_bad_risk", "risk", "R9"))).toBe("23514");
    expect(await code(ins("a_http", "terms_url", "http://insecure.example"))).toBe("23514");
  });
});

describe("sv_data_provenance", () => {
  it("a job and an admin can label, a member cannot", async () => {
    expect(await code(label(job))).toBe("ok");
    expect(await code(label(A(ids.admin)))).toBe("ok");
    expect(await code(label(A(ids.member)))).toBe("42501");
  });

  it("is append-only: no update, delete or truncate", async () => {
    expect(
      await code(
        run(A(ids.owner), (c) => c.query("update sv_data_provenance set precision = 'exact'")),
      ),
    ).toBe("42501");
    expect(await code(run(A(ids.owner), (c) => c.query("delete from sv_data_provenance")))).toBe(
      "42501",
    );
    expect(await code(withClient(db.user, (c) => c.query("truncate sv_data_provenance")))).toBe(
      "42501",
    );
  });

  it("requires precision, method and tier from the allowed lists", async () => {
    expect(await code(label(job, { precision: "guess" }))).toBe("23514");
    expect(await code(label(job, { precision: null }))).toBe("23502");
    expect(await code(label(job, { method: "scrape" }))).toBe("23514");
    expect(await code(label(job, { free_tier: "F9" }))).toBe("23514");
  });

  it("rejects an unknown provider or license, a bad subject table name, and more than 10 notes", async () => {
    expect(await code(label(job, { provider_id: "no_such" }))).toBe("23503");
    expect(await code(label(job, { source_license_id: randomUUID() }))).toBe("23503");
    expect(await code(label(job, { subject_table: "Drop Table;" }))).toBe("23514");
    expect(await code(label(job, { notes: Array.from({ length: 11 }, () => "n") }))).toBe("23514");
    expect(
      await code(label(job, { notes: ["no-live-search"], source_license_id: ids.licenseId })),
    ).toBe("ok");
  });

  it("cannot label for another workspace, or for another workspace's site", async () => {
    expect(await code(label(A(ids.owner), { workspace_id: ids.wsB }))).toBe("42501");
    expect(await code(label(job, { site_id: ids.siteB }))).toBe("23503");
  });

  it("another workspace and a missing context read nothing", async () => {
    expect(
      (
        await run({ ws: ids.wsB, user: ids.ownerB }, (c) =>
          c.query("select * from sv_data_provenance"),
        )
      ).rowCount,
    ).toBe(0);
    expect(
      (await withClient(db.user, (c) => c.query("select * from sv_data_provenance"))).rowCount,
    ).toBe(0);
    expect(
      (await run(A(ids.member), (c) => c.query("select * from sv_data_provenance"))).rowCount,
    ).toBeGreaterThanOrEqual(3);
  });

  it("keeps retention_until as a plain column (no job deletes by it)", async () => {
    expect(await code(label(job, { retention_until: "2027-12-05T00:00:00Z" }))).toBe("ok");
  });
});
