import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { evaluateProfit, guardProblems, type GuardConfig } from "./profit-guard.ts";

const here = dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(
  readFileSync(join(here, "profit-guard.config.json")).toString(),
) as GuardConfig;
const quota = JSON.parse(
  readFileSync(join(here, "../../../config/ai-quota.defaults.json")).toString(),
) as { plans: Record<string, { prompts: number; engines: number; checks: number | null }> };

const cell = (id: string) => {
  const c = evaluateProfit(cfg).find((x) => x.id === id);
  if (c === undefined) throw new Error(`no cell ${id}`);
  return c;
};

describe("profit guard", () => {
  it("fails if any plan and action goes below the minimum margin without an owner-pending note", () => {
    const p = guardProblems(cfg);
    expect(p.newlyBelow).toEqual([]);
  });

  it("keeps the notes honest: an acknowledged cell that is fine now must be removed from the list", () => {
    expect(guardProblems(cfg).staleAcks).toEqual([]);
  });

  it("uses the same plan prices and tracking limits as the quota config", () => {
    for (const [plan, p] of Object.entries(cfg.plans)) {
      expect(quota.plans[plan], plan).toMatchObject({
        prompts: p.trackingPrompts,
        engines: p.trackingEngines,
      });
      // The cap the guard assumes is the cap the product enforces (Basic has no AI checks).
      if (p.aiChecks) expect(quota.plans[plan]?.checks, plan).toBe(p.maxAiChecksPerMonth ?? null);
    }
  });

  it("computes the known cells (worst-case cost = top of the cost class, UNVERIFIED inputs)", () => {
    expect(cell("pro:check:standard").margin).toBeCloseTo(0.62, 2);
    expect(cell("pro:check:premium").margin).toBeCloseTo(0.557, 2);
    expect(cell("agency:check:standard").margin).toBeCloseTo(0.397, 2);
    expect(cell("agency:check:premium").margin).toBeCloseTo(0.296, 2);
    expect(cell("pro:plan:all_credits_standard_checks").margin).toBeCloseTo(0.506, 2);
    // With the 400 checks a month cap (owner 2026-12-09 12:53) Agency stays above the floor.
    expect(cell("agency:plan:all_credits_standard_checks").margin).toBeCloseTo(0.503, 2);
    expect(cell("agency:plan:all_credits_premium_checks").margin).toBeCloseTo(0.412, 2);
  });

  it("goes red when a cost rises or a price falls", () => {
    const dearer: GuardConfig = {
      ...cfg,
      costPerSampleUsd: { standard: 0.04, premium: 0.07 },
      acknowledgedBelowMinimum: {},
    };
    expect(guardProblems(dearer).newlyBelow.length).toBeGreaterThan(0);
    const pro = cfg.plans.pro;
    if (pro === undefined) throw new Error("no pro plan");
    const cheaper: GuardConfig = {
      ...cfg,
      plans: {
        ...cfg.plans,
        pro: { ...pro, priceUsd: 20 },
      },
    };
    expect(guardProblems(cheaper).newlyBelow).toContain("pro:check:standard");
  });

  it("payment fees lower every margin", () => {
    const fee: GuardConfig = { ...cfg, paymentFeeRate: 0.05 };
    for (const c of evaluateProfit(fee)) expect(c.margin).toBeLessThan(cell(c.id).margin);
  });

  it("Basic has no AI cells", () => {
    expect(evaluateProfit(cfg).some((c) => c.plan === "basic")).toBe(false);
  });
});
