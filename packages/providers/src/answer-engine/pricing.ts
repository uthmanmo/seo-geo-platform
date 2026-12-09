// ADR-016 slice 1: cost class and credit prices.
// Owner decisions: 2026-12-08 20:04 and 20:07 (credit prices), 2026-12-09 09:47 (class limits).
// Vendor token and search rates are NOT in code: they change, and the numbers in
// docs/architecture/ai-engine-comparison-2026-12-09.md are UNVERIFIED until real usage is measured.

import type { CostClass } from "./types.ts";

/** Cost per sample, in USD, at or below which a model is standard class. */
export const STANDARD_MAX_USD_PER_SAMPLE = 0.02;
/** Cost per sample, in USD, at or below which a model is premium class. Above it: not sold at the table prices. */
export const PREMIUM_MAX_USD_PER_SAMPLE = 0.035;

export type EngineClassResult = CostClass | "not_sold";

export function classifyCostPerSample(costUsd: number): EngineClassResult {
  if (!Number.isFinite(costUsd) || costUsd < 0) throw new RangeError("cost must be a number >= 0");
  if (costUsd <= STANDARD_MAX_USD_PER_SAMPLE) return "standard";
  if (costUsd <= PREMIUM_MAX_USD_PER_SAMPLE) return "premium";
  return "not_sold";
}

export interface SampleCostInput {
  inputTokens: number;
  outputTokens: number;
  /** USD per million tokens, from the vendor's pricing page at the time of measurement. */
  inputUsdPerMillion: number;
  outputUsdPerMillion: number;
  searchCalls: number;
  /** USD per search call. */
  searchUsdPerCall: number;
}

export function sampleCostUsd(c: SampleCostInput): number {
  const values = Object.values(c);
  if (values.some((v) => !Number.isFinite(v) || v < 0)) throw new RangeError("invalid cost input");
  return (
    (c.inputTokens / 1_000_000) * c.inputUsdPerMillion +
    (c.outputTokens / 1_000_000) * c.outputUsdPerMillion +
    c.searchCalls * c.searchUsdPerCall
  );
}

export type RunKind = "check" | "track";

/** Credits per run: Check = 3 samples of one prompt on one engine; track = one sample per prompt, engine and week. */
export const AI_CREDIT_PRICES: Readonly<Record<RunKind, Readonly<Record<CostClass, number>>>> = {
  check: { standard: 10, premium: 16 },
  track: { standard: 5, premium: 8 },
};

/** Samples per run kind. */
export const SAMPLES_PER_RUN: Readonly<Record<RunKind, number>> = { check: 3, track: 1 };

export function creditsForRun(kind: RunKind, cls: EngineClassResult): number {
  if (cls === "not_sold") throw new RangeError("this engine class is not sold at the table prices");
  return AI_CREDIT_PRICES[kind][cls];
}
