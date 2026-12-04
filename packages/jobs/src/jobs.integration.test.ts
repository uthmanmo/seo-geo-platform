import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMigratedDatabase,
  startTestCluster,
  type TestCluster,
  type TestDatabase,
} from "@seo-geo/db/test-db";
import { createBoss, installQueues } from "./boss.js";
import { registerWorkers } from "./handlers.js";
import { getJobOverview } from "./overview.js";
import { EXPIRY_QUEUE, QUEUE_SCHEMA, TEST_QUEUE, type QueueSpec } from "./queues.js";

// Fast retries so the proof runs in seconds. Production numbers live in queues.ts.
const FAST: QueueSpec = {
  ...TEST_QUEUE,
  retryLimit: 2,
  retryDelaySeconds: 1,
  retryBackoff: false,
  retryDelayMaxSeconds: 2,
  expireInSeconds: 10,
};

const CRASH: QueueSpec = {
  ...FAST,
  name: "system.crash",
  deadLetter: "system.crash.dead",
  expireInSeconds: 5,
};

let cluster: TestCluster;
let db: TestDatabase;

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  await installQueues(db.owner, "app_user", [FAST, CRASH, EXPIRY_QUEUE]);
}, 120_000);
afterAll(async () => {
  await db.drop();
  await cluster.stop();
});

async function waitFor<T>(fn: () => Promise<T | undefined>, ms = 30_000): Promise<T> {
  const until = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v !== undefined) return v;
    if (Date.now() > until) throw new Error("timed out");
    await new Promise((r) => setTimeout(r, 250));
  }
}

describe("worker queue", () => {
  it("a failing job retries, then lands in the dead-letter queue; a good job completes", async () => {
    const boss = createBoss(db.user, { supervise: true });
    boss.on("error", () => undefined);
    await boss.start();
    try {
      const calls = { expire: 0 };
      await registerWorkers(boss, {
        ledger: {
          expireStale: () => {
            calls.expire += 1;
            return Promise.resolve({ expired: 0, skipped: 0 });
          },
        },
      });
      const ok = await boss.send(FAST.name, {});
      const bad = await boss.send(FAST.name, { fail: true });
      expect(ok).not.toBeNull();
      expect(bad).not.toBeNull();
      const done = await waitFor(async () => {
        const [j] = await boss.findJobs(FAST.name, { id: ok ?? "" });
        return j?.state === "completed" ? j : undefined;
      });
      expect(done.state).toBe("completed");
      const dead = await waitFor(async () => {
        const rows = await boss.findJobs(FAST.deadLetter, {});
        return rows.length > 0 ? rows : undefined;
      });
      expect(dead).toHaveLength(1);
      const [failed] = await boss.findJobs(FAST.name, { id: bad ?? "" });
      expect(failed?.state).toBe("failed");
      expect(failed?.retryCount).toBe(FAST.retryLimit);
      const app = new pg.Pool({ ...db.user, max: 1 });
      try {
        const row = (await getJobOverview(app)).find((o) => o.queue === FAST.name);
        expect(row).toEqual({
          queue: FAST.name,
          queued: 0,
          running: 0,
          succeeded: 1,
          failed: 1,
          dead: 1,
        });
      } finally {
        await app.end();
      }
    } finally {
      await boss.stop({ graceful: false, close: true });
    }
  }, 60_000);

  it("a worker killed mid-job: the job is retried by another worker", async () => {
    const first = createBoss(db.user, { supervise: false });
    first.on("error", () => undefined);
    await first.start();
    let started = false;
    await first.work(CRASH.name, async () => {
      started = true;
      await new Promise(() => undefined);
    });
    const id = await first.send(CRASH.name, {});
    await waitFor(() => Promise.resolve(started ? true : undefined));
    // Simulates a crash: no graceful drain, the job stays active in the database.
    await first.stop({ graceful: false, close: true });
    const second = createBoss(db.user, { supervise: true });
    second.on("error", () => undefined);
    await second.start();
    try {
      let handled = 0;
      await second.work(CRASH.name, () => {
        handled += 1;
        return Promise.resolve();
      });
      const done = await waitFor(async () => {
        const [j] = await second.findJobs(CRASH.name, { id: id ?? "" });
        return j?.state === "completed" ? j : undefined;
      }, 60_000);
      expect(done.retryCount).toBeGreaterThanOrEqual(1);
      expect(handled).toBe(1);
    } finally {
      await second.stop({ graceful: false, close: true });
    }
  }, 90_000);

  it("the runtime role cannot create or alter anything in the queue schema", async () => {
    const app = new pg.Pool({ ...db.user, max: 1 });
    try {
      await expect(app.query(`create table ${QUEUE_SCHEMA}.sneaky (id int)`)).rejects.toMatchObject(
        {
          code: "42501",
        },
      );
      await expect(app.query(`drop table ${QUEUE_SCHEMA}.job`)).rejects.toMatchObject({
        code: "42501",
      });
    } finally {
      await app.end();
    }
  });
});
