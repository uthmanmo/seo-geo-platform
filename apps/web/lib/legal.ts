// X04: the legal pages are drafts until the owner approves the text (LEGAL_PAGES_APPROVED=true, a
// deliberate deploy change). Until then the pages carry a banner and noindex, and public sign-up
// is closed in production, so no real customer accepts text nobody approved. Outside production
// (development, tests) sign-up stays open. Nothing here claims legal compliance.
type Env = Record<string, string | undefined>;

export const TERMS_SECTIONS = [
  "service",
  "accounts",
  "acceptableUse",
  "credits",
  "ip",
  "liability",
  "termination",
  "law",
  "changes",
] as const;

export const PRIVACY_SECTIONS = [
  "collect",
  "why",
  "retention",
  "processors",
  "rights",
  "storage",
  "contact",
] as const;

export type LegalKind = "terms" | "privacy" | "contact";

/** True only for the exact value "true". Unset, empty or anything else means not approved. */
export function legalPagesApproved(env: Env = process.env): boolean {
  return env.LEGAL_PAGES_APPROVED === "true";
}

/** Public sign-up is open outside production, and in production only once the legal text is approved. */
export function publicSignupOpen(env: Env = process.env): boolean {
  return env.NODE_ENV !== "production" || legalPagesApproved(env);
}
