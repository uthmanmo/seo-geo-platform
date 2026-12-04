import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PgRateLimiter, type RateRule } from "./rate-limit.ts";
import { createHarness, stopCluster, type Harness } from "./harness.ts";

let h: Harness;
let limiter: PgRateLimiter;
beforeAll(async () => {
  h = await createHarness();
  limiter = new PgRateLimiter(h.appPool);
}, 120_000);
afterAll(async () => {
  await h.close();
  await stopCluster();
});

const rule: RateRule = { name: "test.rule", windowSeconds: 60, max: 2 };

describe("PgRateLimiter", () => {
  it("lets max hits through per subject, then refuses with a wait time", async () => {
    const who = randomUUID();
    expect((await limiter.hit(rule, who)).allowed).toBe(true);
    expect((await limiter.hit(rule, who)).allowed).toBe(true);
    const third = await limiter.hit(rule, who);
    expect(third.allowed).toBe(false);
    expect(third.retryAfterSeconds).toBeGreaterThan(0);
    expect(third.retryAfterSeconds).toBeLessThanOrEqual(60);
  });

  it("counts each subject and each rule name separately", async () => {
    const a = randomUUID();
    const b = randomUUID();
    await limiter.hit(rule, a);
    await limiter.hit(rule, a);
    expect((await limiter.hit(rule, a)).allowed).toBe(false);
    expect((await limiter.hit(rule, b)).allowed).toBe(true);
    expect((await limiter.hit({ ...rule, name: "other.rule" }, a)).allowed).toBe(true);
  });

  it("throws on a bad rule instead of letting the call through", async () => {
    await expect(limiter.hit({ ...rule, max: 0 }, randomUUID())).rejects.toMatchObject({
      code: "22023",
    });
  });
});
