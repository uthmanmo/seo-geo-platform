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

// Z2.3: audit runs and findings, as app_user, on real PostgreSQL.

let cluster: TestCluster;
let db: TestDatabase;
const ids = {
  owner: randomUUID(),
  admin: randomUUID(),
  member: randomUUID(),
  ownerB: randomUUID(),
  wsA: randomUUID(),
  wsB: randomUUID(),
  verified: randomUUID(),
  pending: randomUUID(),
  siteB: randomUUID(),
};

interface Who {
  ws: string;
  user?: string;
}
type Q = Parameters<Parameters<typeof withClient>[1]>[0];
const run = <T>(who: Who, fn: (c: Q) => Promise<T>): Promise<T> =>
  withClient(db.user, (c) =>
    inTenant(
      c,
      who.user === undefined ? { workspaceId: who.ws } : { workspaceId: who.ws, userId: who.user },
      () => fn(c),
    ),
  );
const JOB: Who = { ws: ids.wsA };
async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return "ok";
  } catch (e) {
    return (e as { code?: string }).code ?? "error";
  }
}
let siteCounter = 0;
// 0021 allows one active run per site, so a call without a site gets a fresh verified one.
const newRun = async (who: Who, siteArg?: string): Promise<string> => {
  let site = siteArg;
  if (site === undefined) {
    site = randomUUID();
    siteCounter += 1;
    const fresh = site;
    const domain = `fresh${String(siteCounter)}.example.test`;
    await withClient(db.admin, (c) =>
      c.query(
        `insert into sv_sites (id, workspace_id, domain, display_name, created_by, status, verified_at) values ($1,$2,$3,'F','${ids.owner}','verified', now())`,
        [fresh, ids.wsA, domain],
      ),
    );
  }
  const id = randomUUID();
  await run(who, (c) =>
    c.query("insert into sv_audit_runs (id, workspace_id, site_id) values ($1,$2,$3)", [
      id,
      who.ws,
      site,
    ]),
  );
  return id;
};
const finding = (
  who: Who,
  runId: string,
  over: { url?: string; code?: string; source?: string } = {},
) =>
  run(who, (c) =>
    c.query(
      "insert into sv_audit_findings (workspace_id, run_id, url, source, code, detail) values ($1,$2,$3,$4,$5,'x')",
      [
        who.ws,
        runId,
        over.url ?? "https://a.example.test/p",
        over.source ?? "html",
        over.code ?? "title_missing",
      ],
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
      "insert into workspaces (id, name, slug, created_by) values ($1,'A','aud-a',$3), ($2,'B','aud-b',$4)",
      [ids.wsA, ids.wsB, ids.owner, ids.ownerB],
    );
    await c.query(
      "insert into memberships (workspace_id, user_id, role) values ($1,$3,'owner'), ($1,$4,'admin'), ($1,$5,'member'), ($2,$6,'owner')",
      [ids.wsA, ids.wsB, ids.owner, ids.admin, ids.member, ids.ownerB],
    );
    await c.query(
      `insert into sv_sites (id, workspace_id, domain, display_name, created_by, status, verified_at) values
       ($1,$3,'a.example.test','A','${ids.owner}','verified', now()),
       ($2,$3,'p.example.test','P','${ids.owner}','pending', null),
       ($4,$5,'b.example.test','B','${ids.ownerB}','verified', now())`,
      [ids.verified, ids.pending, ids.wsA, ids.siteB, ids.wsB],
    );
  });
}, 120_000);
afterAll(async () => {
  await db.drop();
  await cluster.stop();
});

describe("creating a run", () => {
  it("owner, admin and the job can start a run on a verified site; a member cannot", async () => {
    await newRun({ ws: ids.wsA, user: ids.owner });
    await newRun({ ws: ids.wsA, user: ids.admin });
    await newRun(JOB);
    expect(await code(newRun({ ws: ids.wsA, user: ids.member }))).toBe("42501");
  });
  it("refuses a pending site and a site of another workspace", async () => {
    expect(await code(newRun(JOB, ids.pending))).toBe("23514");
    expect(await code(newRun(JOB, ids.siteB))).toMatch(/23503|23514/);
    expect(await code(newRun({ ws: ids.wsB }, ids.verified))).toMatch(/23503|23514/);
  });
  it("a run cannot start in any state but queued", async () => {
    expect(
      await code(
        run(JOB, (c) =>
          c.query(
            "insert into sv_audit_runs (workspace_id, site_id, status, started_at) values ($1,$2,'running', now())",
            [ids.wsA, ids.verified],
          ),
        ),
      ),
    ).toBe("23514");
  });
});

describe("run status", () => {
  it("only the job moves a run, and only forward", async () => {
    const id = await newRun(JOB);
    const upd = (who: Who, sql: string) => run(who, (c) => c.query(sql, [id]));
    expect(
      await code(
        upd(
          { ws: ids.wsA, user: ids.owner },
          "update sv_audit_runs set status='running', started_at=now() where id=$1",
        ),
      ),
    ).toBe("ok");
    const r = await run({ ws: ids.wsA, user: ids.owner }, (c) =>
      c.query<{ status: string }>("select status from sv_audit_runs where id=$1", [id]),
    );
    expect(r.rows[0]?.status).toBe("queued"); // owner's update matched no row (policy)
    await upd(JOB, "update sv_audit_runs set status='running', started_at=now() where id=$1");
    await upd(
      JOB,
      "update sv_audit_runs set status='completed', finished_at=now(), pages_found=3 where id=$1",
    );
    expect(await code(upd(JOB, "update sv_audit_runs set status='running' where id=$1"))).toBe(
      "23514",
    );
    expect(await code(upd(JOB, "update sv_audit_runs set pages_found=9 where id=$1"))).toBe(
      "23514",
    );
  });
  it("a queued run cannot jump to completed, and a finished state needs its timestamps", async () => {
    const id = await newRun(JOB);
    expect(
      await code(
        run(JOB, (c) =>
          c.query(
            "update sv_audit_runs set status='completed', started_at=now(), finished_at=now() where id=$1",
            [id],
          ),
        ),
      ),
    ).toBe("23514");
    expect(
      await code(
        run(JOB, (c) => c.query("update sv_audit_runs set status='canceled' where id=$1", [id])),
      ),
    ).toBe("23514");
    expect(
      await code(
        run(JOB, (c) =>
          c.query("update sv_audit_runs set status='canceled', finished_at=now() where id=$1", [
            id,
          ]),
        ),
      ),
    ).toBe("ok");
  });
  it("identity columns cannot be changed", async () => {
    const id = await newRun(JOB);
    for (const col of ["site_id", "workspace_id", "requested_by", "created_at"]) {
      expect(
        await code(
          run(JOB, (c) => c.query(`update sv_audit_runs set ${col}=${col} where id=$1`, [id])),
        ),
        col,
      ).toBe("42501");
    }
  });
});

describe("findings", () => {
  it("the job adds findings to an open run; users, even the owner, cannot", async () => {
    const id = await newRun(JOB);
    await finding(JOB, id);
    expect(await code(finding({ ws: ids.wsA, user: ids.owner }, id))).toBe("42501");
  });
  it("refuses findings on a finished run, a run of another workspace, and bad values", async () => {
    const done = await newRun(JOB);
    await run(JOB, (c) =>
      c.query("update sv_audit_runs set status='canceled', finished_at=now() where id=$1", [done]),
    );
    expect(await code(finding(JOB, done))).toBe("23514");
    const open = await newRun(JOB);
    expect(await code(finding({ ws: ids.wsB }, open))).toMatch(/23503|23514/);
    expect(await code(finding(JOB, open, { url: "javascript:alert(1)" }))).toBe("23514");
    expect(
      await code(finding(JOB, open, { url: "https://a.example.test/" + "x".repeat(2100) })),
    ).toBe("23514");
    expect(await code(finding(JOB, open, { source: "other" }))).toBe("23514");
    expect(await code(finding(JOB, open, { code: "Bad Code!" }))).toBe("23514");
  });
  it("is readable by members of the workspace only, and cannot be edited or deleted", async () => {
    const id = await newRun(JOB);
    await finding(JOB, id);
    const seen = await run({ ws: ids.wsA, user: ids.member }, (c) =>
      c.query("select id from sv_audit_findings where run_id=$1", [id]),
    );
    expect(seen.rows).toHaveLength(1);
    const other = await run({ ws: ids.wsB, user: ids.ownerB }, (c) =>
      c.query("select id from sv_audit_findings"),
    );
    expect(other.rows).toHaveLength(0);
    const runs = await run({ ws: ids.wsB, user: ids.ownerB }, (c) =>
      c.query("select id from sv_audit_runs"),
    );
    expect(runs.rows).toHaveLength(0);
    for (const sql of [
      "update sv_audit_findings set code='x'",
      "delete from sv_audit_findings",
      "delete from sv_audit_runs",
    ]) {
      expect(await code(run(JOB, (c) => c.query(sql))), sql).toBe("42501");
    }
  });
});
