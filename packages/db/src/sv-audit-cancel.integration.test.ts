import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createCancelSignal,
  isCancelRequested,
  reapStaleRuns,
  requestRunCancel,
  requestSiteRunCancel,
} from "./sv-audit-cancel.js";
import { createDbAuditSink } from "./sv-audit-sink.js";
import {
  createMigratedDatabase,
  inTenant,
  startTestCluster,
  withClient,
  type TestCluster,
  type TestDatabase,
} from "./test-db.js";

// P1-01C: cancel and reaper as app_user on a real PostgreSQL, through the same RLS as the app.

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
};
const sites: string[] = [];

interface Who {
  ws?: string;
  user?: string;
}
type Q = Parameters<Parameters<typeof withClient>[1]>[0];
const as = <T>(who: Who, fn: (c: Q) => Promise<T>): Promise<T> =>
  withClient(db.user, (c) =>
    inTenant(
      c,
      {
        ...(who.ws === undefined ? {} : { workspaceId: who.ws }),
        ...(who.user === undefined ? {} : { userId: who.user }),
      },
      () => fn(c),
    ),
  );
const admin = <T>(fn: (c: Q) => Promise<T>): Promise<T> => withClient(db.admin, fn);
const OWNER: Who = { ws: ids.wsA, user: ids.owner };
const ADMIN: Who = { ws: ids.wsA, user: ids.admin };
const MEMBER: Who = { ws: ids.wsA, user: ids.member };
const JOB: Who = { ws: ids.wsA };
const NONE: Who = {};

/** One run on its own site (one active run per site). */
async function newRun(
  status: "queued" | "running" | "completed" = "queued",
  ws = ids.wsA,
  startedAgoSeconds = 0,
): Promise<string> {
  const site = ws === ids.wsA ? randomUUID() : ids.siteB;
  const run = randomUUID();
  await admin(async (c) => {
    if (ws === ids.wsA) {
      await c.query(
        "insert into sv_sites (id, workspace_id, domain, display_name, created_by, status, verified_at) values ($1,$2,$3,'S',$4,'verified', now())",
        [site, ws, `r${site.slice(0, 8)}.example.test`, ids.owner],
      );
      sites.push(site);
    }
    // Insert queued (the guard demands it), then move it with the owner connection.
    await c.query(
      "insert into sv_audit_runs (id, workspace_id, site_id, requested_by) values ($1,$2,$3,$4)",
      [run, ws, site, ids.owner],
    );
    if (status !== "queued") {
      await c.query(
        "update sv_audit_runs set status='running', started_at = now() - make_interval(secs => $2) where id=$1",
        [run, startedAgoSeconds],
      );
    }
    if (status === "completed") {
      await c.query(
        "update sv_audit_runs set status='completed', finished_at = now() where id=$1",
        [run],
      );
    }
  });
  return run;
}
const row = (run: string) =>
  admin(async (c) => {
    const r = await c.query<{
      status: string;
      failure_code: string | null;
      finished_at: Date | null;
      cancel_requested_at: Date | null;
    }>(
      "select status, failure_code, finished_at, cancel_requested_at from sv_audit_runs where id=$1",
      [run],
    );
    return r.rows[0];
  });
const auditCount = (action: string, run: string) =>
  admin(async (c) =>
    Number(
      (
        await c.query<{ n: string }>(
          "select count(*) n from audit_log where action=$1 and target_id=$2",
          [action, run],
        )
      ).rows[0]?.n,
    ),
  );

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  await admin(async (c) => {
    await c.query(
      "insert into users (id, email) values ($1,'o@example.test'), ($2,'a@example.test'), ($3,'m@example.test'), ($4,'ob@example.test')",
      [ids.owner, ids.admin, ids.member, ids.ownerB],
    );
    await c.query(
      "insert into workspaces (id, name, slug, created_by) values ($1,'A','cx-a',$3), ($2,'B','cx-b',$4)",
      [ids.wsA, ids.wsB, ids.owner, ids.ownerB],
    );
    await c.query(
      `insert into memberships (workspace_id, user_id, role) values
       ($1,$3,'owner'), ($1,$4,'admin'), ($1,$5,'member'), ($2,$6,'owner')`,
      [ids.wsA, ids.wsB, ids.owner, ids.admin, ids.member, ids.ownerB],
    );
    await c.query(
      "insert into sv_sites (id, workspace_id, domain, display_name, created_by, status, verified_at) values ($1,$2,'b.example.test','B',$3,'verified', now())",
      [ids.siteB, ids.wsB, ids.ownerB],
    );
  });
}, 120_000);
afterAll(async () => {
  await db.drop();
  await cluster.stop();
});

describe("cancel", () => {
  it("cancels only the run selected for the exact displayed site", async () => {
    const displayedRun = await newRun();
    const displayedSite = sites.at(-1);
    const unrelatedRun = await newRun();
    if (!displayedSite) throw new Error("Expected a fictional site");
    const cancel = (runId: string) =>
      as(OWNER, (c) =>
        requestSiteRunCancel(c, {
          workspaceId: ids.wsA,
          siteId: displayedSite,
          runId,
        }),
      );
    expect(await cancel(unrelatedRun)).toBe("not_found");
    expect(await row(unrelatedRun)).toMatchObject({ status: "queued", cancel_requested_at: null });
    expect(await auditCount("audit.run_canceled", unrelatedRun)).toBe(0);
    expect(await cancel(displayedRun)).toBe("canceled");
    expect(await row(displayedRun)).toMatchObject({ status: "canceled" });
    expect(await auditCount("audit.run_canceled", displayedRun)).toBe(1);
  });

  it("owner and admin cancel a queued run at once, with one audit row", async () => {
    const a = await newRun();
    expect(await as(OWNER, (c) => requestRunCancel(c, a))).toBe("canceled");
    const r = await row(a);
    expect(r?.status).toBe("canceled");
    expect(r?.finished_at).not.toBeNull();
    expect(await auditCount("audit.run_canceled", a)).toBe(1);
    const b = await newRun();
    expect(await as(ADMIN, (c) => requestRunCancel(c, b))).toBe("canceled");
  });

  it("a running run only gets a cancel request; asking twice writes one audit row", async () => {
    const a = await newRun("running");
    expect(await as(OWNER, (c) => requestRunCancel(c, a))).toBe("cancel_requested");
    expect(await as(ADMIN, (c) => requestRunCancel(c, a))).toBe("cancel_requested");
    const r = await row(a);
    expect(r?.status).toBe("running");
    expect(r?.cancel_requested_at).not.toBeNull();
    expect(await auditCount("audit.run_cancel_requested", a)).toBe(1);
  });

  it("a finished run cannot be canceled or changed", async () => {
    const a = await newRun("completed");
    expect(await as(OWNER, (c) => requestRunCancel(c, a))).toBe("finished");
    const r = await row(a);
    expect(r?.status).toBe("completed");
    expect(r?.cancel_requested_at).toBeNull();
    expect(await auditCount("audit.run_canceled", a)).toBe(0);
    // The 0018 guard still refuses a direct change of a finished run.
    await expect(
      admin((c) => c.query("update sv_audit_runs set status='canceled' where id=$1", [a])),
    ).rejects.toMatchObject({ code: "23514" });
  });

  it("a member (not owner or admin) is refused and nothing changes", async () => {
    const a = await newRun();
    await expect(as(MEMBER, (c) => requestRunCancel(c, a))).rejects.toMatchObject({
      code: "42501",
    });
    expect((await row(a))?.status).toBe("queued");
  });

  it("the job role (no user) and a call with no workspace are refused", async () => {
    const a = await newRun();
    await expect(as(JOB, (c) => requestRunCancel(c, a))).rejects.toMatchObject({ code: "42501" });
    await expect(as(NONE, (c) => requestRunCancel(c, a))).rejects.toMatchObject({
      code: "42501",
    });
    expect((await row(a))?.status).toBe("queued");
  });

  it("cross-tenant: the owner of B cannot cancel A's run, and gets no hint it exists", async () => {
    const a = await newRun();
    const out = await as({ ws: ids.wsB, user: ids.ownerB }, (c) => requestRunCancel(c, a));
    expect(out).toBe("not_found");
    expect((await row(a))?.status).toBe("queued");
    // Naming A as the workspace without being a member is refused.
    await expect(
      as({ ws: ids.wsA, user: ids.ownerB }, (c) => requestRunCancel(c, a)),
    ).rejects.toMatchObject({ code: "42501" });
    expect(await as(OWNER, (c) => requestRunCancel(c, randomUUID()))).toBe("not_found");
  });

  it("the app role has no direct update right on a run as a user", async () => {
    const a = await newRun();
    const res = await as(OWNER, (c) =>
      c.query("update sv_audit_runs set cancel_requested_at = now() where id=$1", [a]),
    ).catch((e: unknown) => e);
    // Column grant 0018 does not include cancel_requested_at.
    expect(res).toMatchObject({ code: "42501" });
    expect((await row(a))?.cancel_requested_at).toBeNull();
  });
});

describe("cancel signal", () => {
  it("is false for an open run, true after a cancel request, and stays true", async () => {
    const a = await newRun("running");
    const signal = createCancelSignal(
      { query: (sql, params) => as(JOB, (c) => c.query(sql, params)) },
      { workspaceId: ids.wsA, runId: a },
    );
    expect(await signal()).toBe(false);
    await as(OWNER, (c) => requestRunCancel(c, a));
    expect(await signal()).toBe(true);
    expect(await signal()).toBe(true);
    expect(await as(JOB, (c) => isCancelRequested(c, ids.wsA, a))).toBe(true);
  });

  it("a queued run canceled before it starts reads as stop; another workspace's run does not", async () => {
    const a = await newRun();
    await as(OWNER, (c) => requestRunCancel(c, a));
    expect(await as(JOB, (c) => isCancelRequested(c, ids.wsA, a))).toBe(true);
    // wrong workspace in the job context: row not visible, so false
    expect(await as({ ws: ids.wsB }, (c) => isCancelRequested(c, ids.wsB, a))).toBe(false);
  });

  it("with an interval it does not read the database again inside the interval", async () => {
    let reads = 0;
    let clock = 1000;
    const signal = createCancelSignal(
      {
        query: () => {
          reads += 1;
          return Promise.resolve({ rows: [{ stop: false }], rowCount: 1 });
        },
      },
      { workspaceId: ids.wsA, runId: randomUUID() },
      { checkEveryMs: 500, now: () => clock },
    );
    await signal();
    await signal();
    expect(reads).toBe(1);
    clock += 600;
    await signal();
    expect(reads).toBe(2);
  });

  it("a failed read does not stop the run", async () => {
    const signal = createCancelSignal(
      { query: () => Promise.reject(new Error("db down")) },
      { workspaceId: ids.wsA, runId: randomUUID() },
    );
    expect(await signal()).toBe(false);
  });

  it("a canceled running run ends as canceled with its findings kept; the sink cannot reopen it", async () => {
    const a = await newRun("running");
    const sink = createDbAuditSink(
      { query: (sql, params) => as(JOB, (c) => c.query(sql, params)) },
      { workspaceId: ids.wsA, runId: a },
    );
    await sink.add([{ url: "https://x.example.test/", source: "html", code: "title_missing" }]);
    await as(OWNER, (c) => requestRunCancel(c, a));
    await sink.finish({ status: "canceled", pagesFound: 1 });
    expect((await row(a))?.status).toBe("canceled");
    const n = await admin((c) =>
      c.query<{ n: string }>("select count(*) n from sv_audit_findings where run_id=$1", [a]),
    );
    expect(Number(n.rows[0]?.n)).toBe(1);
    // Too late for a completed result: the run stays canceled.
    await sink.finish({ status: "completed", pagesFound: 9 });
    expect((await row(a))?.status).toBe("canceled");
  });
});

describe("reaper", () => {
  const job = (age: number, limit = 100) => as(NONE, (c) => reapStaleRuns(c, age, limit));

  it("closes an old running run as failed / timed_out, leaves young, queued and finished runs", async () => {
    const old = await newRun("running", ids.wsA, 4000);
    const young = await newRun("running", ids.wsA, 10);
    const queued = await newRun();
    const done = await newRun("completed");
    const reaped = await job(3000);
    expect(reaped.map((r) => r.runId)).toContain(old);
    expect(reaped.find((r) => r.runId === old)?.workspaceId).toBe(ids.wsA);
    const r = await row(old);
    expect(r?.status).toBe("failed");
    expect(r?.failure_code).toBe("timed_out");
    expect(r?.finished_at).not.toBeNull();
    expect(await auditCount("audit.run_timed_out", old)).toBe(1);
    expect((await row(young))?.status).toBe("running");
    expect((await row(queued))?.status).toBe("queued");
    expect((await row(done))?.status).toBe("completed");
    // A second pass finds nothing new for that run.
    expect((await job(3000)).map((x) => x.runId)).not.toContain(old);
    expect(await auditCount("audit.run_timed_out", old)).toBe(1);
  });

  it("works across workspaces and honours the limit", async () => {
    const a1 = await newRun("running", ids.wsA, 9000);
    const a2 = await newRun("running", ids.wsA, 9001);
    const first = await job(8000, 1);
    expect(first).toHaveLength(1);
    const rest = await job(8000, 100);
    expect([...first, ...rest].map((x) => x.runId).sort()).toEqual([a1, a2].sort());
  });

  it("refuses a user, and a bad age", async () => {
    const old = await newRun("running", ids.wsA, 4000);
    await expect(as(OWNER, (c) => reapStaleRuns(c, 3000, 10))).rejects.toMatchObject({
      code: "42501",
    });
    await expect(as(NONE, (c) => reapStaleRuns(c, 0, 10))).rejects.toMatchObject({ code: "22023" });
    await expect(as(NONE, (c) => reapStaleRuns(c, -5, 10))).rejects.toMatchObject({
      code: "22023",
    });
    expect((await row(old))?.status).toBe("running");
    await job(3000);
  });

  it("race: a run that completes first is never overwritten, a locked run is skipped", async () => {
    const old = await newRun("running", ids.wsA, 4000);
    // The live job holds the row (finishing) while the reaper runs: the reaper skips it.
    const holder = new (await import("pg")).default.Client(db.user);
    await holder.connect();
    try {
      await holder.query("begin");
      await holder.query("select set_config('app.workspace_id', $1, true)", [ids.wsA]);
      await holder.query(
        "update sv_audit_runs set status='completed', finished_at=now() where id=$1",
        [old],
      );
      const during = await job(3000);
      expect(during.map((x) => x.runId)).not.toContain(old);
      await holder.query("commit");
    } finally {
      await holder.end();
    }
    expect((await row(old))?.status).toBe("completed");
    expect((await job(3000)).map((x) => x.runId)).not.toContain(old);
    expect((await row(old))?.failure_code).toBeNull();
  });

  it("a late finish from the live job cannot reopen a reaped run", async () => {
    const old = await newRun("running", ids.wsA, 4000);
    await job(3000);
    const sink = createDbAuditSink(
      { query: (sql, params) => as(JOB, (c) => c.query(sql, params)) },
      { workspaceId: ids.wsA, runId: old },
    );
    await sink.finish({ status: "completed", pagesFound: 3 });
    expect((await row(old))?.status).toBe("failed");
    await expect(
      sink.add([{ url: "https://x.example.test/", source: "html", code: "title_missing" }]),
    ).rejects.toMatchObject({ code: "23514" });
  });
});
