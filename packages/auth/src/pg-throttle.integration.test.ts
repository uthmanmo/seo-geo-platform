import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHarness, stopCluster, type Harness } from "./harness.ts";
import { PgThrottleStore } from "./pg-throttle.ts";
import { InMemoryThrottleStore } from "./throttle.ts";

let h: Harness;
beforeAll(async () => {
  h = await createHarness();
}, 120_000);
afterAll(async () => {
  await h.close();
  await stopCluster();
});

const policy = { maxFailures: 3, windowSeconds: 600, baseLockSeconds: 10, maxLockSeconds: 40 };
const T0 = Date.parse("2026-12-07T10:00:00Z");

async function code(p: Promise<unknown>): Promise<string | undefined> {
  try {
    await p;
    return undefined;
  } catch (e) {
    return (e as { code?: string }).code;
  }
}

describe("PgThrottleStore", () => {
  it("behaves exactly like the in-memory store over the same sequence", async () => {
    const pgStore = new PgThrottleStore(h.appPool);
    const mem = new InMemoryThrottleStore();
    const key = `parity:${randomUUID()}`;
    const steps = [0, 1, 2, 3, 20, 25, 70, 71, 700, 701, 702, 703];
    for (const s of steps) {
      const at = T0 + s * 1000;
      expect(await pgStore.recordFailure(key, policy, at)).toEqual(
        await mem.recordFailure(key, policy, at),
      );
      expect(await pgStore.check(key, at + 500)).toEqual(await mem.check(key, at + 500));
    }
  });

  it("locks on the Nth failure, once, and the lock ends on time", async () => {
    const s = new PgThrottleStore(h.appPool);
    const key = `lock:${randomUUID()}`;
    expect((await s.recordFailure(key, policy, T0)).blocked).toBe(false);
    expect((await s.recordFailure(key, policy, T0)).blocked).toBe(false);
    expect(await s.recordFailure(key, policy, T0)).toMatchObject({
      blocked: true,
      justLocked: true,
      retryAfterSeconds: 10,
    });
    expect((await s.check(key, T0 + 5000)).blocked).toBe(true);
    expect((await s.check(key, T0 + 11000)).blocked).toBe(false);
  });

  it("is shared: a second store (another instance, or after a restart) sees the lock", async () => {
    const key = `shared:${randomUUID()}`;
    const a = new PgThrottleStore(h.appPool);
    for (let i = 0; i < 3; i += 1) await a.recordFailure(key, policy, T0);
    const b = new PgThrottleStore(h.appPool);
    expect((await b.check(key, T0 + 1000)).blocked).toBe(true);
  });

  it("parallel failures cannot dodge the count (exactly one call starts the lock)", async () => {
    const s = new PgThrottleStore(h.appPool);
    const key = `race:${randomUUID()}`;
    const results = await Promise.all(
      Array.from({ length: 12 }, () => s.recordFailure(key, policy, T0)),
    );
    expect(results.filter((r) => r.justLocked)).toHaveLength(1);
    expect(Math.max(...results.map((r) => r.failures))).toBe(12);
    expect((await s.check(key, T0 + 1000)).blocked).toBe(true);
  });

  it("a reset clears the lock and keeps the row (nothing is deleted)", async () => {
    const s = new PgThrottleStore(h.appPool);
    const key = `reset:${randomUUID()}`;
    for (let i = 0; i < 3; i += 1) await s.recordFailure(key, policy, T0);
    await s.delete(key);
    expect((await s.check(key, T0 + 1000)).blocked).toBe(false);
    expect((await s.recordFailure(key, policy, T0 + 2000)).failures).toBe(1);
    const n = await h.admin.query("select count(*)::int as n from auth_throttle where key = $1", [
      key,
    ]);
    expect((n.rows[0] as { n: number }).n).toBe(1);
  });

  it("negative: app_user cannot touch the table, and bad arguments are refused", async () => {
    expect(await code(h.appPool.query("select * from auth_throttle"))).toBe("42501");
    expect(
      await code(h.appPool.query("insert into auth_throttle values ('x', 0, now(), 'epoch')")),
    ).toBe("42501");
    expect(await code(h.appPool.query("update auth_throttle set failures = 0"))).toBe("42501");
    expect(await code(h.appPool.query("delete from auth_throttle"))).toBe("42501");
    const s = new PgThrottleStore(h.appPool);
    expect(await code(s.check("", T0))).toBe("22023");
    expect(await code(s.check("x".repeat(201), T0))).toBe("22023");
    expect(await code(s.recordFailure("k", { ...policy, maxFailures: 0 }, T0))).toBe("22023");
    expect(await code(s.recordFailure("k", { ...policy, windowSeconds: 0 }, T0))).toBe("22023");
    expect(await code(s.recordFailure("k", { ...policy, maxLockSeconds: 1 }, T0))).toBe("22023");
  });

  it("fails closed: a database error is thrown, never an allow", async () => {
    const dead = { query: () => Promise.reject(new Error("db down")) };
    const s = new PgThrottleStore(dead as never);
    await expect(s.check("k", T0)).rejects.toThrow();
    await expect(s.recordFailure("k", policy, T0)).rejects.toThrow();
  });
});
