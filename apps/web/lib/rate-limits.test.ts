import { describe, expect, it } from "vitest";
import type { RateLimiter, RateRule } from "@seo-geo/auth";
import { RULES, withinLimit } from "./rate-limits";

const stub = (answer: boolean | Error): RateLimiter & { calls: [RateRule, string][] } => {
  const calls: [RateRule, string][] = [];
  return {
    calls,
    hit: (rule, subject) => {
      calls.push([rule, subject]);
      return answer instanceof Error
        ? Promise.reject(answer)
        : Promise.resolve({ allowed: answer, retryAfterSeconds: 5 });
    },
  };
};

describe("withinLimit", () => {
  it("passes the rule and the user id to the limiter and returns its answer", async () => {
    const ok = stub(true);
    expect(await withinLimit(RULES.profileSave, "u1", ok)).toBe(true);
    expect(ok.calls).toEqual([[RULES.profileSave, "u1"]]);
    expect(await withinLimit(RULES.profileSave, "u1", stub(false))).toBe(false);
  });

  it("refuses when the counter cannot be read", async () => {
    expect(await withinLimit(RULES.memberChange, "u1", stub(new Error("db down")))).toBe(false);
  });

  it("has distinct rule names and sane windows", () => {
    const names = Object.values(RULES).map((r) => r.name);
    expect(new Set(names).size).toBe(names.length);
    for (const r of Object.values(RULES)) {
      expect(r.max).toBeGreaterThan(0);
      expect(r.windowSeconds).toBeGreaterThanOrEqual(60);
    }
  });
});
