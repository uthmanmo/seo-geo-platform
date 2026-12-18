/**
 * Offline first-party history coverage fixture. Computes per-source coverage from
 * trusted server-side facts only (test or fixture reads); never call this with
 * request-body data. No table, provider transport, route, persistence, import job
 * or entitlement decision lives here. Audit, GSC and GA4 facts are covered
 * separately and are never merged into one bucket.
 */

const DAY_MS = 86_400_000;
export const MAX_COVERAGE_WINDOW_DAYS = 31;
const MAX_AUDIT_SNAPSHOTS = 100;

export interface CoverageWindow {
  from: string;
  through: string;
}

export type CoverageStatus =
  | "no_connection"
  | "provider_unavailable"
  | "importing"
  | "not_yet_observed"
  | "stale"
  | "partial"
  | "ready";

interface Scope {
  workspaceId: string;
  siteId: string;
}

interface AuditSnapshotFact {
  day: string;
  snapshotId: string;
}

/** Point-in-time local audit snapshots. Audits have no daily series and no connection. */
export interface AuditCoverageFact {
  kind: "audit";
  workspaceId: string;
  siteId: string;
  timezone: "UTC";
  snapshots: readonly AuditSnapshotFact[];
}

interface GoogleDayFact {
  day: string;
  quality: "complete" | "partial";
  /** A measured zero is a valid observation; null is no observation, never a zero. */
  value: number | null;
}

/** One stored Google daily series for exactly one current connection. */
export interface GoogleCoverageFact {
  kind: "gsc" | "ga4";
  workspaceId: string;
  siteId: string;
  connection: { property: string; revision: number } | null;
  /** Trusted sync state for this exact connection. */
  sync: "idle" | "importing" | "unavailable" | "stale";
  timezone?: string;
  /** Provenance of the stored rows, including the report's aggregation boundary. */
  observed?: { property: string; revision: number; reportShape: string };
  days: readonly GoogleDayFact[];
}

export interface SourceCoverage {
  status: CoverageStatus;
  /** Opaque workspace/site/source/property/revision identity. Never compare across lineages. */
  lineage: string;
  requested: CoverageWindow;
  observedDays: number;
  timezone?: string;
  /** Earliest day with a valid observation within the requested window. */
  earliestDay?: string;
  latestDay?: string;
  /** Requested days with no valid observation. Gaps are listed, never filled or carried forward. */
  missingDays?: readonly string[];
}

/** Source day labels stay Gregorian calendar labels; never convert a source day to another zone. */
function dayNumber(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000-")) return NaN;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
    ? time / DAY_MS
    : NaN;
}

function toDay(index: number): string {
  return new Date(index * DAY_MS).toISOString().slice(0, 10);
}

/** Consecutive expected day numbers for the inclusive window, or null when invalid. */
function windowDayNumbers(window: CoverageWindow): number[] | null {
  const from = dayNumber(window.from);
  const through = dayNumber(window.through);
  const length = through - from + 1;
  if (!Number.isInteger(length) || length < 1 || length > MAX_COVERAGE_WINDOW_DAYS) return null;
  return Array.from({ length }, (_, offset) => from + offset);
}

function validZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

function auditCoverage(
  scope: Scope,
  window: CoverageWindow,
  expected: readonly number[],
  fact: AuditCoverageFact,
): SourceCoverage | null {
  // Widen literal types so untrusted runtime values are still checked, not assumed.
  const f: {
    kind: string;
    workspaceId: string;
    siteId: string;
    timezone: string;
    snapshots: readonly AuditSnapshotFact[];
  } = fact;
  if (
    f.kind !== "audit" ||
    f.workspaceId !== scope.workspaceId ||
    f.siteId !== scope.siteId ||
    f.timezone !== "UTC" ||
    f.snapshots.length > MAX_AUDIT_SNAPSHOTS
  )
    return null;
  const lineage = `${scope.workspaceId}/${scope.siteId}/audit/local`;
  const first = expected[0];
  const last = expected.at(-1);
  if (first === undefined || last === undefined) return null;
  const seenIds = new Set<string>();
  const seenDays = new Set<number>();
  for (const snapshot of f.snapshots) {
    const day = dayNumber(snapshot.day);
    if (
      !Number.isFinite(day) ||
      day < first ||
      day > last ||
      !snapshot.snapshotId ||
      seenIds.has(snapshot.snapshotId)
    )
      return null;
    seenIds.add(snapshot.snapshotId);
    seenDays.add(day);
  }
  if (f.snapshots.length === 0)
    return {
      status: "not_yet_observed",
      lineage,
      requested: window,
      observedDays: 0,
      timezone: "UTC",
    };
  const ordered = [...seenDays];
  return {
    status: "ready",
    lineage,
    requested: window,
    observedDays: ordered.length,
    timezone: "UTC",
    earliestDay: toDay(Math.min(...ordered)),
    latestDay: toDay(Math.max(...ordered)),
  };
}

function googleCoverage(
  scope: Scope,
  window: CoverageWindow,
  expected: readonly number[],
  fact: GoogleCoverageFact,
): SourceCoverage | null {
  // Widen literal types so untrusted runtime values are still checked, not assumed.
  const f: {
    kind: string;
    workspaceId: string;
    siteId: string;
    connection: { property: string; revision: number } | null;
    sync: string;
    timezone?: string;
    observed?: { property: string; revision: number; reportShape: string };
    days: readonly GoogleDayFact[];
  } = fact;
  if (
    (f.kind !== "gsc" && f.kind !== "ga4") ||
    f.workspaceId !== scope.workspaceId ||
    f.siteId !== scope.siteId
  )
    return null;
  if (f.connection === null)
    return {
      status: "no_connection",
      lineage: `${scope.workspaceId}/${scope.siteId}/${f.kind}/none`,
      requested: window,
      observedDays: 0,
    };
  const { property, revision } = f.connection;
  if (!property || !Number.isSafeInteger(revision) || revision < 1 || revision > 2147483647)
    return null;
  // Exactly one report shape per source in this fixture. Keep it in the lineage.
  const shape = f.kind === "gsc" ? "gsc_origin_page_prefix" : "ga4_exact_organic_host";
  const lineage = JSON.stringify([
    scope.workspaceId,
    scope.siteId,
    f.kind,
    shape,
    property,
    revision,
  ]);
  // Never splice a different property, revision or report shape into this lineage.
  if (
    (f.days.length > 0 && f.observed === undefined) ||
    (f.observed !== undefined &&
      (f.observed.property !== property ||
        f.observed.revision !== revision ||
        f.observed.reportShape !== shape))
  )
    return null;
  if (f.sync === "unavailable")
    return { status: "provider_unavailable", lineage, requested: window, observedDays: 0 };
  const first = expected[0];
  const last = expected.at(-1);
  if (first === undefined || last === undefined) return null;
  const byDay = new Map<number, GoogleDayFact>();
  for (const row of f.days) {
    const day = dayNumber(row.day);
    if (!Number.isFinite(day) || day < first || day > last || byDay.has(day)) return null;
    if (row.value !== null && (!Number.isSafeInteger(row.value) || row.value < 0)) return null;
    byDay.set(day, row);
  }
  if (byDay.size === 0)
    return {
      status: f.sync === "importing" ? "importing" : "not_yet_observed",
      lineage,
      requested: window,
      observedDays: 0,
    };
  if (f.timezone === undefined || !validZone(f.timezone)) return null;
  const timezone = f.timezone;
  const observed = new Set<number>();
  let partialQuality = false;
  for (const [day, row] of byDay) {
    if (row.quality === "complete" && row.value !== null) observed.add(day);
    else partialQuality = true;
  }
  if (observed.size === 0)
    return {
      status: f.sync === "importing" ? "importing" : "partial",
      lineage,
      requested: window,
      observedDays: 0,
      timezone,
      missingDays: expected.map(toDay),
    };
  const ordered = [...observed];
  const missing = expected.filter((day) => !observed.has(day));
  const latestObserved = Math.max(...ordered);
  let status: CoverageStatus;
  if (f.sync === "importing") status = "importing";
  else if (f.sync === "stale") status = "stale";
  else if (missing.length === 0 && !partialQuality) status = "ready";
  // An incomplete observation is partial coverage, never staleness or a zero.
  else if (partialQuality) status = "partial";
  else status = "partial";
  return {
    status,
    lineage,
    requested: window,
    observedDays: observed.size,
    timezone,
    earliestDay: toDay(Math.min(...ordered)),
    latestDay: toDay(latestObserved),
    ...(missing.length > 0 ? { missingDays: missing.map(toDay) } : {}),
  };
}

/**
 * Compose coverage for the supplied sources. Returns null when any fact is malformed,
 * belongs to another tenant or site, or carries a different lineage than the current
 * connection: callers must fail closed rather than show blended coverage.
 */
export function historyCoverageFixture(input: {
  scope: Scope;
  window: CoverageWindow;
  audit?: AuditCoverageFact;
  google?: GoogleCoverageFact;
}): { window: CoverageWindow; audit?: SourceCoverage; google?: SourceCoverage } | null {
  const { scope, window } = input;
  if (!scope.workspaceId || !scope.siteId) return null;
  const expected = windowDayNumbers(window);
  if (expected === null) return null;
  const result: { window: CoverageWindow; audit?: SourceCoverage; google?: SourceCoverage } = {
    window,
  };
  if (input.audit !== undefined) {
    const coverage = auditCoverage(scope, window, expected, input.audit);
    if (coverage === null) return null;
    result.audit = coverage;
  }
  if (input.google !== undefined) {
    const coverage = googleCoverage(scope, window, expected, input.google);
    if (coverage === null) return null;
    result.google = coverage;
  }
  return result;
}
