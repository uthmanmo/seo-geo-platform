import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMigratedDatabase,
  startTestCluster,
  type TestCluster,
  type TestDatabase,
} from "@seo-geo/db/test-db";
import { freeToolUrlHash, latestFreeToolRun, recordFreeToolRun } from "@seo-geo/db/sites";

let cluster: TestCluster;
let db: TestDatabase;
let pool: pg.Pool;
beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  pool = new pg.Pool({ ...db.user, max: 2 });
}, 120_000);
afterAll(async () => {
  await pool.end();
  await db.drop();
  await cluster.stop();
});

const result = {
  score: 90,
  findings: [],
  blockedAiCrawlers: [],
  finalUrl: "https://a.test/",
  fetchedAt: "x",
};

describe("free_tool_runs", () => {
  it("stores and reads the newest run per URL hash as the app role, without any context", async () => {
    const h = freeToolUrlHash("https://a.test/");
    expect(await latestFreeToolRun(pool, h)).toBeNull();
    await recordFreeToolRun(pool, { urlHash: h, url: "https://a.test/", result });
    await recordFreeToolRun(pool, {
      urlHash: h,
      url: "https://a.test/",
      result: { ...result, score: 70 },
    });
    const run = await latestFreeToolRun(pool, h);
    expect(run?.result.score).toBe(70);
    expect(await latestFreeToolRun(pool, freeToolUrlHash("https://b.test/"))).toBeNull();
  });

  it("the app role cannot update or delete a stored run", async () => {
    await expect(
      pool.query("update free_tool_runs set url = 'https://zzzzzzzz'"),
    ).rejects.toThrow();
    await expect(pool.query("delete from free_tool_runs")).rejects.toThrow();
  });
});
