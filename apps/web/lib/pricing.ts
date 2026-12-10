// List prices decided by the owner on 2026-12-07 (docs/STATE.md, "plan prices"). Monthly, in US
// dollars, by country group. Config only: change them here and nowhere else. Tax, the way the
// visitor's country is found, and the plan limits are tracked separately.
export const PRICE_GROUPS = ["us", "eu", "sa", "eg"] as const;
export type PriceGroup = (typeof PRICE_GROUPS)[number];

// Visitor country groups approved by the owner on 2026-12-08 (docs/STATE.md): "us" is the USA and
// English-speaking countries, "eu" is the EU member states plus the Gulf without Saudi Arabia,
// "sa" is Saudi Arabia, "eg" is Egypt, and every other country falls into "us" by default.
const US_GROUP_COUNTRIES = ["us", "gb", "ca", "au", "nz", "ie"] as const;
const EU_MEMBER_STATES = [
  "at",
  "be",
  "bg",
  "hr",
  "cy",
  "cz",
  "dk",
  "ee",
  "fi",
  "fr",
  "de",
  "gr",
  "hu",
  "it",
  "lv",
  "lt",
  "lu",
  "mt",
  "nl",
  "pl",
  "pt",
  "ro",
  "sk",
  "si",
  "es",
  "se",
] as const;
const GULF_WITHOUT_SA = ["ae", "qa", "kw", "bh", "om"] as const;

/** Maps an ISO 3166-1 alpha-2 country code (any case) to its price group; unknown codes fall into "us". */
export function priceGroupForCountry(country: string | null): PriceGroup {
  const code = country?.toLowerCase() ?? "";
  if (code === "sa") return "sa";
  if (code === "eg") return "eg";
  if ((EU_MEMBER_STATES as readonly string[]).includes(code)) return "eu";
  if ((GULF_WITHOUT_SA as readonly string[]).includes(code)) return "eu";
  // Explicit for readability: the approved default for every other country is the "us" group.
  if ((US_GROUP_COUNTRIES as readonly string[]).includes(code)) return "us";
  return "us";
}

export const PAID_PLANS = ["basic", "pro", "agency"] as const;
export type PaidPlan = (typeof PAID_PLANS)[number];

export const MONTHLY_USD: Record<PriceGroup, Record<PaidPlan, number>> = {
  us: { basic: 29, pro: 79, agency: 199 },
  eu: { basic: 25, pro: 69, agency: 179 },
  sa: { basic: 19, pro: 49, agency: 129 },
  eg: { basic: 9, pro: 25, agency: 69 },
};

/** Owner decision, 2026-12-10: annual list price only; no billing is wired. */
export const ANNUAL_DISCOUNT = 0.2;

export function annualPriceUsd(monthly: number): number {
  return Math.round(monthly * 12 * (1 - ANNUAL_DISCOUNT) * 100) / 100;
}

export function intervalUsdOptions(amount: number) {
  return {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  } as const;
}

export function formatIntervalUsd(amount: number): string {
  return new Intl.NumberFormat("en-US", intervalUsdOptions(amount)).format(amount);
}

/** "$29" with Latin digits in both languages (the v4 spec keeps Latin digits); the amount is the same text in Arabic and English. */
export function formatUsd(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * One row of a plan's feature list. `key` is the suffix under pricing.features in the catalog;
 * rows with a {count}/{months} placeholder carry `value`. Included rows render with a check,
 * excluded with a cross (Semrush-style comparison, owner decision 2026-12-08).
 */
export interface PlanFeatureRow {
  key: string;
  included: boolean;
  value?: number;
}

/** Approved plan feature lists (owner, 2026-12-08, v2). Presentation only: no enforcement yet. */
export const PLAN_FEATURES: Record<PaidPlan, PlanFeatureRow[]> = {
  basic: [
    { key: "sites", included: true, value: 5 },
    { key: "credits", included: true, value: 1000 },
    { key: "pages", included: true, value: 100 },
    { key: "keywordTracking", included: true },
    { key: "exports", included: true },
    { key: "alerts", included: true },
    { key: "history", included: true, value: 3 },
    { key: "seats", included: true, value: 1 },
    { key: "aiVisibility", included: false },
    { key: "competitorReports", included: false },
    { key: "apiMcp", included: false },
    { key: "whiteLabel", included: false },
  ],
  pro: [
    { key: "sites", included: true, value: 15 },
    { key: "credits", included: true, value: 5000 },
    { key: "pages", included: true, value: 250 },
    { key: "keywordTracking", included: true },
    { key: "exports", included: true },
    { key: "alerts", included: true },
    { key: "history", included: true, value: 12 },
    { key: "seats", included: true, value: 3 },
    { key: "aiVisibility", included: true },
    { key: "competitorReports", included: true },
    { key: "apiMcp", included: true },
    { key: "whiteLabel", included: false },
  ],
  agency: [
    { key: "sites", included: true, value: 40 },
    { key: "credits", included: true, value: 20000 },
    { key: "pages", included: true, value: 1000 },
    { key: "keywordTracking", included: true },
    { key: "exports", included: true },
    { key: "alerts", included: true },
    { key: "historyUnlimited", included: true },
    { key: "seats", included: true, value: 10 },
    { key: "aiVisibility", included: true },
    { key: "competitorReports", included: true },
    { key: "apiMcp", included: true },
    { key: "whiteLabel", included: true },
  ],
};
