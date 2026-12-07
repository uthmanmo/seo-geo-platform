// List prices decided by the owner on 2026-12-07 (docs/STATE.md, "plan prices"). Monthly, in US
// dollars, by country group. Config only: change them here and nowhere else. Tax, the way the
// visitor's country is found, the annual discount and the plan limits are not decided.
export const PRICE_GROUPS = ["us", "eu", "sa", "eg"] as const;
export type PriceGroup = (typeof PRICE_GROUPS)[number];

export const PAID_PLANS = ["basic", "pro", "agency"] as const;
export type PaidPlan = (typeof PAID_PLANS)[number];

export const MONTHLY_USD: Record<PriceGroup, Record<PaidPlan, number>> = {
  us: { basic: 29, pro: 79, agency: 199 },
  eu: { basic: 25, pro: 69, agency: 179 },
  sa: { basic: 19, pro: 49, agency: 129 },
  eg: { basic: 9, pro: 25, agency: 69 },
};

/** "$29" with Latin digits in both languages (the v4 spec keeps Latin digits); the amount is the same text in Arabic and English. */
export function formatUsd(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}
