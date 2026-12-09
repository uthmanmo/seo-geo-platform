import { describe, expect, it } from "vitest";
import { readAiQuotaConfig } from "./ai-quota.ts";

describe("ai quota config", () => {
  it("matches the owner decision of 2026-12-09", () => {
    const c = readAiQuotaConfig({});
    expect(c.plans.basic).toEqual({ prompts: 0, engines: 0 });
    expect(c.plans.pro).toEqual({ prompts: 30, engines: 3 });
    expect(c.plans.agency).toEqual({ prompts: 150, engines: 5 });
  });
  it("takes overrides from the environment", () => {
    const c = readAiQuotaConfig({ AI_QUOTA_PRO_PROMPTS: "10", AI_QUOTA_PRO_ENGINES: "2" });
    expect(c.plans.pro).toEqual({ prompts: 10, engines: 2 });
  });
  it("rejects invalid values and half-zero quotas", () => {
    expect(() => readAiQuotaConfig({ AI_QUOTA_PRO_PROMPTS: "-1" })).toThrow();
    expect(() => readAiQuotaConfig({ AI_QUOTA_PRO_PROMPTS: "x" })).toThrow();
    expect(() => readAiQuotaConfig({ AI_QUOTA_PRO_PROMPTS: "0" })).toThrow();
  });
});
