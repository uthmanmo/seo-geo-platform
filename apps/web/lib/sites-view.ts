// Z3.2: pure helpers for the sites screens (message keys only, no text).
import type { SiteStatus, VerificationRow } from "@seo-geo/db/sites";

const ERRORS = ["invalid", "duplicate", "forbidden", "generic", "rateLimited"] as const;

/** Maps the ?error= value to a message key, or null. Unknown values show nothing. */
export function siteErrorKey(value: unknown): string | null {
  const found = ERRORS.find((e) => e === value);
  if (found === undefined) return null;
  return found === "duplicate" ? "sites.duplicate" : `sites.error.${found}`;
}

export function statusKey(status: SiteStatus): string {
  return status === "verified"
    ? "sites.status.verified"
    : status === "archived"
      ? "sites.status.archived"
      : "sites.status.unverified";
}

const RESULTS = ["verified", "failed", "expired", "domain_already_verified"] as const;
export type CheckResultKey = (typeof RESULTS)[number];

export function parseResult(value: unknown): CheckResultKey | null {
  return RESULTS.find((r) => r === value) ?? null;
}

const CODES = [
  "expired",
  "bad_domain",
  "not_found",
  "mismatch",
  "bad_status",
  "redirect_off_domain",
  "fetch_blocked",
  "fetch_failed",
  "dns_failed",
  "page_too_large",
] as const;

/** Only known failure codes become a message key; anything else is dropped. */
export function failureKey(value: unknown): string | null {
  const found = CODES.find((c) => c === value);
  return found === undefined ? null : `sites.verify.failure.${found}`;
}

/** A return URL can request a notice, but cannot say what actually happened. */
export function siteVerificationNotice(
  site: SiteStatus,
  check: Pick<VerificationRow, "status" | "failureCode" | "checkedAt"> | null,
  requested: unknown,
): { result: CheckResultKey; failure: string | null } | null {
  if (site === "archived" || !check?.checkedAt) return null;
  const result =
    check.status === "failed" && check.failureCode === "domain_already_verified"
      ? "domain_already_verified"
      : parseResult(check.status);
  if (result === null || result !== parseResult(requested)) return null;
  if (result === "verified" && site !== "verified") return null;
  return { result, failure: result === "verified" ? null : failureKey(check.failureCode) };
}

const RUN_FAILURES = [
  "insufficient_credits",
  "site_not_verified",
  "bad_domain",
  "robots_unreachable",
  "start_disallowed",
  "rate_limited",
  "time_limit",
  "runner_error",
] as const;

/** Message key for a run's failure code; unknown codes get the generic text. */
export function runFailureKey(code: string | null): string {
  // The worker reaper and runner use different codes for the same customer-facing outcome.
  if (code === "timed_out") return "audit.page.failure.time_limit";
  const found = RUN_FAILURES.find((c) => c === code);
  return `audit.page.failure.${found ?? "unknown"}`;
}
