// Profit guard (owner requirement 2026-12-09 12:26): every plan and every AI action must stay
// profitable at the worst-case cost. Pure functions, config-driven. Cost inputs are UNVERIFIED
// assumptions (see docs/architecture/ai-engine-comparison-2026-12-09.md) until real usage is measured.
// Worst-case cost per sample is the top of each cost class (pricing.ts), because an engine above
// the class limit is not sold at these prices. Payment fees are an input (default 0, UNVERIFIED).

import { AI_CREDIT_PRICES, SAMPLES_PER_RUN, type RunKind } from "./pricing.ts";
import type { CostClass } from "./types.ts";

export interface GuardPlan {
  priceUsd: number;
  credits: number;
  trackingPrompts: number;
  trackingEngines: number;
  /** False for a plan that has no AI visibility at all (Basic). */
  aiChecks: boolean;
  /** Most AI checks per calendar month (owner 2026-12-09 12:53), or null for no cap beyond credits. */
  maxAiChecksPerMonth?: number | null;
}

export interface GuardConfig {
  /** Gross margin floor, 0 to 1. A proposal until the owner states one. */
  minMargin: number;
  /** Most ISO weeks whose Monday falls in one calendar month. */
  weeksPerPeriodMax: number;
  /** Share of revenue lost to payment fees, 0 to 1. UNVERIFIED. */
  paymentFeeRate: number;
  costPerSampleUsd: Readonly<Record<CostClass, number>>;
  plans: Readonly<Record<string, GuardPlan>>;
  /** Cells that are known to be below the minimum and waiting for an owner decision, with the reason. */
  acknowledgedBelowMinimum: Readonly<Record<string, string>>;
}

export interface GuardCell {
  /** plan:action:class, e.g. agency:check:premium. */
  id: string;
  plan: string;
  kind: "action" | "plan_worst_case";
  revenueUsd: number;
  costUsd: number;
  margin: number;
  ok: boolean;
  acknowledged: boolean;
}

function margin(revenue: number, cost: number, fee: number): number {
  return 1 - cost / (revenue * (1 - fee));
}

/** All cells. `ok` means margin is at or above the floor. */
export function evaluateProfit(cfg: GuardConfig): GuardCell[] {
  const cells: GuardCell[] = [];
  const add = (
    id: string,
    plan: string,
    kind: GuardCell["kind"],
    revenueUsd: number,
    costUsd: number,
  ): void => {
    const m = margin(revenueUsd, costUsd, cfg.paymentFeeRate);
    cells.push({
      id,
      plan,
      kind,
      revenueUsd,
      costUsd,
      margin: m,
      ok: m >= cfg.minMargin,
      acknowledged: Object.hasOwn(cfg.acknowledgedBelowMinimum, id),
    });
  };
  for (const [plan, p] of Object.entries(cfg.plans)) {
    if (!p.aiChecks) continue;
    const creditUsd = p.priceUsd / p.credits;
    const classes: CostClass[] = ["standard", "premium"];
    for (const cls of classes) {
      const price = AI_CREDIT_PRICES.check[cls];
      add(
        `${plan}:check:${cls}`,
        plan,
        "action",
        price * creditUsd,
        SAMPLES_PER_RUN.check * cfg.costPerSampleUsd[cls],
      );
    }
    // Scheduled tracking is a plan quota, not a credit action (owner decision 2026-12-09 12:10), so
    // its cost belongs to the plan: the whole quota used every week, standard class engines only.
    const trackingRuns =
      p.trackingPrompts * p.trackingEngines * cfg.weeksPerPeriodMax * SAMPLES_PER_RUN.track;
    const trackingCost = trackingRuns * cfg.costPerSampleUsd.standard;
    for (const cls of classes) {
      const byCredits = p.credits / AI_CREDIT_PRICES.check[cls];
      const checks = Math.min(byCredits, p.maxAiChecksPerMonth ?? byCredits);
      const checkCost = checks * SAMPLES_PER_RUN.check * cfg.costPerSampleUsd[cls];
      add(
        `${plan}:plan:all_credits_${cls}_checks`,
        plan,
        "plan_worst_case",
        p.priceUsd,
        trackingCost + checkCost,
      );
    }
  }
  return cells;
}

/** Cells below the floor that are not acknowledged, plus acknowledged cells that are fine now (stale notes). */
export function guardProblems(cfg: GuardConfig): { newlyBelow: string[]; staleAcks: string[] } {
  const cells = evaluateProfit(cfg);
  const ids = new Set(cells.map((c) => c.id));
  return {
    newlyBelow: cells.filter((c) => !c.ok && !c.acknowledged).map((c) => c.id),
    staleAcks: Object.keys(cfg.acknowledgedBelowMinimum).filter(
      (id) => !ids.has(id) || cells.find((c) => c.id === id)?.ok === true,
    ),
  };
}

export type { RunKind };
