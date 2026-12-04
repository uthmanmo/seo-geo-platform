import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMigratedDatabase,
  startTestCluster,
  type TestCluster,
  type TestDatabase,
} from "@seo-geo/db/test-db";
import { createBoss, getJobOverview, installQueues, TEST_QUEUE } from "@seo-geo/jobs";
import { startWorker } from "./worker.js";

let cluster: TestCluster;
let db: TestDatabase;

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  await installQueues(db.owner, "app_user");
}, 120_000);
afterAll(async () => {
  await db.drop();
  await cluster.stop();
});

describe("worker app", () => {
  it("starts with the runtime role, runs a job, and stops cleanly", async () => {
    const worker = await startWorker(db.user);
    const producer = createBoss(db.user, { supervise: false });
    producer.on("error", () => undefined);
    await producer.start();
    const pool = new pg.Pool({ ...db.user, max: 1 });
    try {
      const id = await producer.send(TEST_QUEUE.name, {});
      expect(id).not.toBeNull();
      const until = Date.now() + 30_000;
      for (;;) {
        const row = (await getJobOverview(pool)).find((o) => o.queue === TEST_QUEUE.name);
        if (row?.succeeded === 1) break;
        if (Date.now() > until) throw new Error("job did not complete");
        await new Promise((r) => setTimeout(r, 250));
      }
    } finally {
      await producer.stop({ graceful: false, close: true });
      await worker.stop();
      await pool.end();
    }
  }, 60_000);
});
