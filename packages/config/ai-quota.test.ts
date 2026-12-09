import { describe, expect, it } from "vitest";
import { readAiQuotaConfig } from "./ai-quota.ts";

describe("ai quota config", () => {
  it("matches the owner decision of 2026-12-09", () => {
    const c = readAiQuotaConfig({});
    expect(c.plans.basic).toEqual({ prompts: 0, engines: 0, checks: 0 });
    expect(c.plans.pro).toEqual({ prompts: 30, engines: 3, checks: null });
    expect(c.plans.agency).toEqual({ prompts: 150, engines: 5, checks: 400 });
  });
  it("takes overrides from the environment", () => {
    const c = readAiQuotaConfig({ AI_QUOTA_PRO_PROMPTS: "10", AI_QUOTA_PRO_ENGINES: "2" });
    expect(c.plans.pro).toEqual({ prompts: 10, engines: 2, checks: null });
  });
  it("takes a check cap override, and none removes it", () => {
    expect(readAiQuotaConfig({ AI_QUOTA_AGENCY_CHECKS: "500" }).plans.agency?.checks).toBe(500);
    expect(readAiQuotaConfig({ AI_QUOTA_AGENCY_CHECKS: "none" }).plans.agency?.checks).toBeNull();
    expect(() => readAiQuotaConfig({ AI_QUOTA_AGENCY_CHECKS: "-3" })).toThrow();
  });
  it("rejects invalid values and half-zero quotas", () => {
    expect(() => readAiQuotaConfig({ AI_QUOTA_PRO_PROMPTS: "-1" })).toThrow();
    expect(() => readAiQuotaConfig({ AI_QUOTA_PRO_PROMPTS: "x" })).toThrow();
    expect(() => readAiQuotaConfig({ AI_QUOTA_PRO_PROMPTS: "0" })).toThrow();
  });
});
