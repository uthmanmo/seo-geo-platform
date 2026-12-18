import {
  compareFirstPartySearchWindows,
  compareFirstPartySearchYearOverYear,
} from "./first-party-history.ts";

type Window = Parameters<typeof compareFirstPartySearchWindows>[0];
interface Scope {
  workspaceId: string;
  siteId: string;
  page: string;
  lineage: string;
  searchType: string;
  segment: string;
}
interface Observation extends Window {
  scope: Scope;
  disposition: "canonical" | "redirected" | "unknown";
}
interface Thresholds {
  version: "fixture-v1";
  minimumBaselineClicks: number;
  minimumClickDropBps: number;
  minimumDecliningDays: number;
  impressionDropBps: number;
}
const int = (n: number, min: number, max: number) =>
  Number.isSafeInteger(n) && n >= min && n <= max;

/** Offline observed page decline signal, never a diagnosis or notification. */
export function contentDeclineFixture(input: {
  scope: Scope;
  allowedFixtureRead: boolean;
  current: Observation;
  prior: Observation;
  previousYear?: Observation;
  thresholds: Thresholds;
}) {
  const denied = { status: "unavailable" } as const;
  const insufficient = { status: "insufficient_evidence" } as const;
  const { scope, current, prior, thresholds } = input;
  if (!input.allowedFixtureRead || !scope.workspaceId || !scope.siteId) return denied;
  const same = (o: Observation) =>
    o.scope.workspaceId === scope.workspaceId &&
    o.scope.siteId === scope.siteId &&
    o.scope.page === scope.page &&
    o.scope.searchType === scope.searchType &&
    o.scope.segment === scope.segment &&
    o.scope.lineage === scope.lineage &&
    o.lineage === scope.lineage;
  if (!same(current) || !same(prior)) return denied;
  if (
    !scope.page.startsWith("https://") ||
    !scope.segment ||
    scope.searchType !== "web" ||
    current.disposition !== "canonical" ||
    prior.disposition !== "canonical" ||
    !int(thresholds.minimumBaselineClicks, 1, 1_000_000) ||
    !int(thresholds.minimumClickDropBps, 1, 10000) ||
    !int(thresholds.impressionDropBps, 1, 10000) ||
    !int(thresholds.minimumDecliningDays, 2, 31)
  )
    return insufficient;
  const result = compareFirstPartySearchWindows(current, prior);
  if (
    !result ||
    result.prior.clicks < thresholds.minimumBaselineClicks ||
    current.rows.length < thresholds.minimumDecliningDays
  )
    return insufficient;
  const rows = (w: Observation) => [...w.rows].sort((a, b) => a.day.localeCompare(b.day));
  const last = rows(prior);
  const decliningDays = rows(current).filter(
    (row, i) => (row.clicks ?? 0) < (last[i]?.clicks ?? 0),
  ).length;
  const previousYear = input.previousYear;
  const seasonal =
    previousYear && same(previousYear) && previousYear.disposition === "canonical"
      ? compareFirstPartySearchYearOverYear(current, previousYear)
      : null;
  const trace = {
    page: scope.page,
    lineage: scope.lineage,
    segment: scope.segment,
    timezone: current.timezone,
    current: current.period,
    baseline: prior.period,
    version: thresholds.version,
    daysObserved: current.rows.length,
    decliningDays,
    change: result,
    ...(seasonal && previousYear
      ? { yearOverYear: { period: previousYear.period, change: seasonal } }
      : {}),
  };
  const reaches = (recent: number, baseline: number, basisPoints: number) =>
    baseline > recent &&
    BigInt(baseline - recent) * 10000n >= BigInt(baseline) * BigInt(basisPoints);
  if (
    !reaches(result.current.clicks, result.prior.clicks, thresholds.minimumClickDropBps) ||
    decliningDays < thresholds.minimumDecliningDays
  )
    return { status: "not_observed", trace } as const;
  return {
    status: "observed_decline",
    pattern: reaches(
      result.current.impressions,
      result.prior.impressions,
      thresholds.impressionDropBps,
    )
      ? "clicks_and_impressions_declined"
      : "clicks_declined_without_matching_impression_drop",
    cause: "not_assessed",
    trace,
  } as const;
}
