import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMigratedDatabase,
  startTestCluster,
  withClient,
  type TestCluster,
  type TestDatabase,
} from "@seo-geo/db/test-db";
import { AUDIT_QUEUE, createBoss, installQueues } from "@seo-geo/jobs";
import pg from "pg";
import { Ledger } from "@seo-geo/credits";
import { startWorker } from "./worker.js";
import type { AuditWiring } from "./audit-wiring.js";

// Z3.0: the audit job through a real queue and a real database. The page fetcher is a fake that
// serves one fixture page; nothing here touches a network. The token is a test placeholder.

let cluster: TestCluster;
let db: TestDatabase;
const ids = { owner: randomUUID(), ws: randomUUID(), site: randomUUID() };

const PAGE = "<html lang='en'><head><title>Home</title></head><body><h1>Hi</h1></body></html>";
const seen: string[] = [];
const wiring = (enabled: boolean): AuditWiring => ({
  enabled,
  productToken: "TestOnlyPlaceholderBot",
  maxPages: 3,
  maxDepth: 1,
  fetchPage: (url) => {
    seen.push(url);
    if (url.endsWith("/robots.txt")) {
      return Promise.resolve({ status: 404, contentType: "text/plain", body: "", url });
    }
    return Promise.resolve({ status: 200, contentType: "text/html", body: PAGE, url });
  },
});

let testPool: pg.Pool | undefined;
function ledgerFor(): Ledger {
  testPool ??= new pg.Pool({ ...db.user, max: 2 });
  return new Ledger({ pool: testPool });
}
let grantN = 0;
async function grantCredits(amount: number): Promise<void> {
  grantN += 1;
  await ledgerFor().grant(ids.ws, {
    amount,
    key: `test-grant-${String(grantN)}`,
    actorUserId: ids.owner,
  });
}
const balance = (): Promise<number> => ledgerFor().balance(ids.ws);
async function waitDone(run: string): Promise<string> {
  const until = Date.now() + 30_000;
  for (;;) {
    const s = await runStatus(run);
    if (["canceled", "completed", "failed"].includes(s)) return s;
    if (Date.now() > until) throw new Error(`run ended as ${s}`);
    await new Promise((r) => setTimeout(r, 250));
  }
}

async function newRun(): Promise<string> {
  const id = randomUUID();
  // 0021: one active run per site. An earlier test may have left one queued: close it first.
  await withClient(db.admin, (c) =>
    c.query(
      "update sv_audit_runs set status='canceled', finished_at=now() where site_id=$1 and status in ('queued','running')",
      [ids.site],
    ),
  );
  await withClient(db.admin, (c) =>
    c.query("insert into sv_audit_runs (id, workspace_id, site_id) values ($1,$2,$3)", [
      id,
      ids.ws,
      ids.site,
    ]),
  );
  return id;
}

async function runStatus(id: string): Promise<string> {
  return withClient(db.admin, async (c) => {
    const r = await c.query("select status::text as s from sv_audit_runs where id = $1", [id]);
    return (r.rows[0] as { s: string }).s;
  });
}

async function send(data: unknown): Promise<void> {
  const producer = createBoss(db.user, { supervise: false });
  producer.on("error", () => undefined);
  await producer.start();
  try {
    // exclusive queue policy: one queued job per singletonKey, so the key is the run id (as enqueueAuditRun does)
    await producer.send(AUDIT_QUEUE.name, data as object, {
      singletonKey: (data as { runId: string }).runId,
    });
  } finally {
    await producer.stop({ graceful: false, close: true });
  }
}

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  await installQueues(db.owner, "app_user");
  await withClient(db.admin, async (c) => {
    await c.query("insert into users (id, email) values ($1,'o@example.test')", [ids.owner]);
    await c.query(
      "insert into workspaces (id, name, slug, created_by) values ($1,'A','audit-q',$2)",
      [ids.ws, ids.owner],
    );
    await c.query("insert into memberships (workspace_id, user_id, role) values ($1,$2,'owner')", [
      ids.ws,
      ids.owner,
    ]);
    await c.query(
      "insert into sv_sites (id, workspace_id, domain, display_name, created_by, status, verified_at) values ($1,$2,'a.example.test','A',$3,'verified', now())",
      [ids.site, ids.ws, ids.owner],
    );
  });
  await grantCredits(100);
}, 120_000);
afterAll(async () => {
  await testPool?.end();
  await db.drop();
  await cluster.stop();
});

describe("audit job", () => {
  it("shipped default (flag off): a queued job is not picked up", async () => {
    const run = await newRun();
    const worker = await startWorker(db.user);
    try {
      await send({ workspaceId: ids.ws, runId: run });
      await new Promise((r) => setTimeout(r, 3000));
      expect(await runStatus(run)).toBe("queued");
    } finally {
      await worker.stop();
    }
  }, 60_000);

  it("enabled with an injected fetcher: the run completes and records its pages", async () => {
    const run = await newRun();
    const worker = await startWorker(db.user, { audit: wiring(true) });
    try {
      await send({ workspaceId: ids.ws, runId: run });
      const until = Date.now() + 30_000;
      while ((await runStatus(run)) !== "completed") {
        if (Date.now() > until) throw new Error(`run ended as ${await runStatus(run)}`);
        await new Promise((r) => setTimeout(r, 250));
      }
      expect(seen.some((u) => u.startsWith("https://a.example.test"))).toBe(true);
    } finally {
      await worker.stop();
    }
  }, 60_000);

  it("P1-01C: a cancel request during the crawl stops before the next page and keeps what was found", async () => {
    const run = await newRun();
    const pages: string[] = [];
    const links = [1, 2, 3, 4, 5].map((n) => `<a href="/p${String(n)}">p${String(n)}</a>`).join("");
    const body = `<html lang='en'><head><title>T</title></head><body><h1>Hi</h1>${links}</body></html>`;
    const w: AuditWiring = {
      ...wiring(true),
      maxPages: 6,
      maxDepth: 2,
      fetchPage: async (url) => {
        if (url.endsWith("/robots.txt")) {
          return { status: 404, contentType: "text/plain", body: "", url };
        }
        pages.push(url);
        // The owner presses cancel while the second page is being fetched.
        if (pages.length === 2) {
          await withClient(db.admin, (c) =>
            c.query("update sv_audit_runs set cancel_requested_at = now() where id = $1", [run]),
          );
        }
        return { status: 200, contentType: "text/html", body, url };
      },
    };
    const worker = await startWorker(db.user, { audit: w });
    try {
      await send({ workspaceId: ids.ws, runId: run });
      const until = Date.now() + 30_000;
      while (!["canceled", "completed", "failed"].includes(await runStatus(run))) {
        if (Date.now() > until) throw new Error(`run ended as ${await runStatus(run)}`);
        await new Promise((r) => setTimeout(r, 250));
      }
      expect(await runStatus(run)).toBe("canceled");
      // Stopped before the next page: exactly the two pages fetched so far, not all six.
      expect(pages).toHaveLength(2);
      const found = await withClient(db.admin, (c) =>
        c.query("select count(*)::int as n from sv_audit_findings where run_id = $1", [run]),
      );
      expect((found.rows[0] as { n: number }).n).toBeGreaterThan(0);
    } finally {
      await worker.stop();
    }
  }, 60_000);

  it("credits: a completed run is charged for analyzed pages only and the rest is released", async () => {
    const before = await balance();
    const run = await newRun();
    const worker = await startWorker(db.user, { audit: wiring(true) });
    try {
      await send({ workspaceId: ids.ws, runId: run });
      expect(await waitDone(run)).toBe("completed");
      // wiring(true) serves one HTML page with no links: exactly 1 analyzed page, cap was 3.
      expect(await balance()).toBe(before - 1);
      expect(await ledgerFor().reservedTotal(ids.ws)).toBe(0);
    } finally {
      await worker.stop();
    }
  }, 60_000);

  it("credits: a canceled run is free", async () => {
    const before = await balance();
    const run = await newRun();
    await withClient(db.admin, (c) =>
      c.query("update sv_audit_runs set cancel_requested_at = now() where id = $1", [run]),
    );
    const worker = await startWorker(db.user, { audit: wiring(true) });
    try {
      await send({ workspaceId: ids.ws, runId: run });
      expect(await waitDone(run)).toBe("canceled");
      expect(await balance()).toBe(before);
    } finally {
      await worker.stop();
    }
  }, 60_000);

  it("credits: too few credits refuses the run, fetches nothing and charges nothing", async () => {
    const other = randomUUID();
    const site = randomUUID();
    await withClient(db.admin, async (c) => {
      await c.query(
        "insert into workspaces (id, name, slug, created_by) values ($1,'B','poor',$2)",
        [other, ids.owner],
      );
      await c.query(
        "insert into sv_sites (id, workspace_id, domain, display_name, created_by, status, verified_at) values ($1,$2,'b.example.test','B',$3,'verified', now())",
        [site, other, ids.owner],
      );
    });
    const run = randomUUID();
    await withClient(db.admin, (c) =>
      c.query("insert into sv_audit_runs (id, workspace_id, site_id) values ($1,$2,$3)", [
        run,
        other,
        site,
      ]),
    );
    const mark = seen.length;
    const ledger = ledgerFor();
    await ledger.grant(other, { amount: 2, key: "poor-grant", actorUserId: ids.owner });
    const worker = await startWorker(db.user, { audit: wiring(true) });
    try {
      await send({ workspaceId: other, runId: run });
      expect(await waitDone(run)).toBe("failed");
      expect(seen.length).toBe(mark);
      expect(await ledger.balance(other)).toBe(2);
      // The first workspace's balance is untouched by the other workspace's run.
      expect(await ledger.reservedTotal(ids.ws)).toBe(0);
    } finally {
      await worker.stop();
    }
  }, 60_000);
});
