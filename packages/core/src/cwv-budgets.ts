// Z2.0: Core Web Vitals budgets and a pure checker for audit results.
// Source: https://web.dev/articles/vitals (read 2026-12-05): "good" at the 75th percentile is
// LCP within 2.5 seconds, INP 200 milliseconds or less, CLS 0.1 or less. VERIFIED from that page.
// These are Google's published thresholds, kept as config so a change is one edit with a source.
// No measurement runs here. Lab values and field values are different things and are labelled.

export type CwvMetric = "lcp_ms" | "inp_ms" | "cls";
export type CwvSource = "lab" | "field";

export interface CwvBudget {
  /** Largest value that still counts as good. */
  good: number;
  unit: "ms" | "score";
}

export const CWV_BUDGETS: Readonly<Record<CwvMetric, CwvBudget>> = {
  lcp_ms: { good: 2500, unit: "ms" },
  inp_ms: { good: 200, unit: "ms" },
  cls: { good: 0.1, unit: "score" },
};

export const CWV_SOURCE_URL = "https://web.dev/articles/vitals";

export interface CwvSample {
  metric: CwvMetric;
  value: number;
  source: CwvSource;
  /** Field data only: the percentile the value is for. Budgets apply at 75. */
  percentile?: number;
}

export type CwvVerdict = "good" | "over_budget" | "invalid" | "not_comparable";

export interface CwvFinding {
  metric: CwvMetric;
  source: CwvSource;
  value: number;
  budget: number;
  verdict: CwvVerdict;
}

/**
 * Compare samples with the budgets. A negative or non-finite value is invalid. A field sample at
 * a percentile other than 75 is not comparable (the budget is defined at the 75th). A lab value
 * can be over budget, but is never called a pass for real users: callers must show `source`.
 */
export function checkCwv(
  samples: CwvSample[],
  budgets: Readonly<Record<CwvMetric, CwvBudget>> = CWV_BUDGETS,
): CwvFinding[] {
  return samples.map((s) => {
    const budget = budgets[s.metric].good;
    let verdict: CwvVerdict;
    if (!Number.isFinite(s.value) || s.value < 0) verdict = "invalid";
    else if (s.source === "field" && s.percentile !== 75) verdict = "not_comparable";
    else verdict = s.value <= budget ? "good" : "over_budget";
    return { metric: s.metric, source: s.source, value: s.value, budget, verdict };
  });
}
