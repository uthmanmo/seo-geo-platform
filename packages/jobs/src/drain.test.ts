import { describe, expect, it } from "vitest";
import { drainQueues, enqueueOncePerWindow, type DrainBoss } from "./drain.js";

interface Job {
  id: string;
  data: unknown;
}

function fakeBoss(queues: Record<string, Job[]>) {
  const done: string[] = [];
  const failed: { ids: string[]; data: unknown }[] = [];
  const boss = {
    fetch: (name: string, opts?: { batchSize?: number }) => {
      const q = queues[name] ?? [];
      return Promise.resolve(q.splice(0, opts?.batchSize ?? 1));
    },
    complete: (_name: string, ids: string | string[]) => {
      done.push(...(Array.isArray(ids) ? ids : [ids]));
      return Promise.resolve({});
    },
    fail: (_name: string, ids: string | string[], data?: unknown) => {
      failed.push({ ids: Array.isArray(ids) ? ids : [ids], data });
      return Promise.resolve({});
    },
    send: () => Promise.resolve("id"),
  } as unknown as DrainBoss;
  return { boss, done, failed };
}

describe("drainQueues", () => {
  it("runs every batch until the queue is empty and completes the jobs", async () => {
    const { boss, done } = fakeBoss({
      a: [1, 2, 3, 4, 5].map((n) => ({ id: `a${String(n)}`, data: {} })),
    });
    const sizes: number[] = [];
    const r = await drainQueues(
      boss,
      {
        a: (jobs) => {
          sizes.push(jobs.length);
          return Promise.resolve();
        },
      },
      { budgetMs: 1000, batchSize: 2 },
    );
    expect(sizes).toEqual([2, 2, 1]);
    expect(done).toHaveLength(5);
    expect(r).toEqual({ completed: 5, failed: 0, outOfTime: false });
  });

  it("fails a batch when the handler throws, without the error text, and goes on to the next queue", async () => {
    const { boss, done, failed } = fakeBoss({
      a: [{ id: "a1", data: {} }],
      b: [{ id: "b1", data: {} }],
    });
    const r = await drainQueues(
      boss,
      {
        a: () => Promise.reject(new Error("postgres://user:secret@host/db")),
        b: () => Promise.resolve(),
      },
      { budgetMs: 1000, batchSize: 5 },
    );
    expect(r).toEqual({ completed: 1, failed: 1, outOfTime: false });
    expect(done).toEqual(["b1"]);
    expect(JSON.stringify(failed)).not.toContain("secret");
  });

  it("stops starting batches when the budget is spent and says so", async () => {
    const { boss } = fakeBoss({
      a: [1, 2, 3].map((n) => ({ id: `a${String(n)}`, data: {} })),
    });
    let t = 0;
    const r = await drainQueues(
      boss,
      {
        a: () => {
          t += 600;
          return Promise.resolve();
        },
      },
      { budgetMs: 1000, batchSize: 1, now: () => t },
    );
    expect(r).toEqual({ completed: 2, failed: 0, outOfTime: true });
  });

  it("refuses a bad batch size or budget", async () => {
    const { boss } = fakeBoss({});
    await expect(drainQueues(boss, {}, { budgetMs: 1000, batchSize: 0 })).rejects.toThrow();
    await expect(drainQueues(boss, {}, { budgetMs: 0, batchSize: 1 })).rejects.toThrow();
  });
});

describe("enqueueOncePerWindow", () => {
  it("reports whether a job was created and passes the window", async () => {
    const calls: unknown[] = [];
    const send = (name: string, _d: unknown, o: unknown) => {
      calls.push([name, o]);
      return Promise.resolve(calls.length === 1 ? "x" : null);
    };
    const boss = { send } as unknown as Pick<import("pg-boss").PgBoss, "send">;
    expect(await enqueueOncePerWindow(boss, "q", 60)).toBe(true);
    expect(await enqueueOncePerWindow(boss, "q", 60)).toBe(false);
    expect(calls[0]).toEqual(["q", { singletonKey: "cron", singletonSeconds: 60 }]);
    await expect(enqueueOncePerWindow(boss, "q", 0)).rejects.toThrow();
  });
});
