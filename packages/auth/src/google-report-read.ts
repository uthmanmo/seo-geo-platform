import { isFlagEnabled } from "@seo-geo/core/flags";

type Provider = "gsc" | "ga4";
interface Scope {
  workspaceId: string;
  siteId: string;
  provider: Provider;
}
interface Snapshot extends Scope {
  status: "connected" | "disconnected";
  revision: number;
  property: string;
  verifiedHost: string;
  origin: string;
}
interface Window {
  from: string;
  through: string;
}
interface Daily {
  day: string;
  primary: number | null;
  keyEvents: number | null;
}
interface ReportQuery extends Window {
  provider: Provider;
  property: string;
  filter: { kind: "gsc_origin_page_prefix" | "ga4_exact_organic_host"; value: string };
}
interface Report extends ReportQuery {
  revision: number;
  rows: readonly Daily[];
  quality: "complete" | "partial";
  /** The timezone of the provider's report dates, not the requesting user. */
  timezone: string;
}
interface Dependencies {
  /** Resolve the actor's authorization and current verified site and connection from trusted state. */
  current(scope: Scope): Promise<Snapshot | null>;
  /** Trusted saved-snapshot reader. No token access, network fetch, or cache refresh. */
  read(scope: Scope, query: ReportQuery, revision: number): Promise<Report | null>;
  enabled?(provider: Provider): boolean;
}
function day(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value
    ? timestamp
    : NaN;
}
function validWindow(window: Window) {
  const first = day(window.from),
    last = day(window.through);
  return (
    Number.isFinite(first) && Number.isFinite(last) && last >= first && last - first < 31 * 86400000
  );
}
function reportQuery(snapshot: Snapshot, window: Window): ReportQuery | null {
  const { verifiedHost: host, origin, provider, property } = snapshot;
  if (
    origin !== `https://${host}` ||
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(
      host,
    ) ||
    host.length > 253
  )
    return null;
  if (provider === "gsc" && (property === `sc-domain:${host}` || property === `${origin}/`))
    return {
      ...window,
      provider,
      property,
      filter: { kind: "gsc_origin_page_prefix", value: `${origin}/` },
    };
  if (provider === "ga4" && /^properties\/[1-9][0-9]{0,30}$/.test(property))
    return {
      ...window,
      provider,
      property,
      filter: { kind: "ga4_exact_organic_host", value: host },
    };
  return null;
}
const metric = (value: number | null) => value === null || (Number.isFinite(value) && value >= 0);

/** Unmounted read boundary for sanitized, already-ingested first-party daily snapshots. */
export function createGoogleReportReader(deps: Dependencies) {
  return async (scope: Scope, window: Window) => {
    const scoped = { ...scope };
    const range = { from: window.from, through: window.through };
    if (!(
      deps.enabled?.(scoped.provider) ??
      isFlagEnabled(scoped.provider === "gsc" ? "gscConnect" : "ga4Connect")
    ))
      return { status: "disabled" } as const;
    if (!validWindow(range)) return { status: "invalid_window" } as const;
    try {
      const before = await deps.current(scoped);
      if (
        before?.workspaceId !== scoped.workspaceId ||
        before.siteId !== scoped.siteId ||
        before.provider !== scoped.provider
      )
        return { status: "unavailable" } as const;
      if (before.status !== "connected") return { status: "disconnected" } as const;
      const revision = before.revision;
      const { verifiedHost, origin } = before;
      const request = reportQuery(before, range);
      if (!request || !Number.isSafeInteger(revision) || revision < 1)
        return { status: "unsupported" } as const;
      const result = await deps.read(
        scoped,
        { ...request, filter: { ...request.filter } },
        revision,
      );
      const after = await deps.current(scoped);
      if (
        after?.workspaceId !== scoped.workspaceId ||
        after.siteId !== scoped.siteId ||
        after.provider !== scoped.provider ||
        after.status !== "connected" ||
        after.revision !== revision ||
        after.verifiedHost !== verifiedHost ||
        after.origin !== origin ||
        after.property !== request.property
      )
        return { status: "unavailable" } as const;
      if (!result) return { status: "no_data" } as const;
      if (
        result.provider !== request.provider ||
        result.property !== request.property ||
        result.filter.kind !== request.filter.kind ||
        result.filter.value !== request.filter.value ||
        result.from !== range.from ||
        result.through !== range.through ||
        result.revision !== revision ||
        !["complete", "partial"].includes(result.quality) ||
        result.rows.length > 31
      )
        return { status: "unsupported" } as const;
      try {
        if (typeof result.timezone !== "string" || result.timezone === "")
          return { status: "unsupported" } as const;
        new Intl.DateTimeFormat("en", { timeZone: result.timezone });
      } catch {
        return { status: "unsupported" } as const;
      }
      const seen = new Set<string>();
      for (const row of result.rows) {
        if (
          !Number.isFinite(day(row.day)) ||
          row.day < range.from ||
          row.day > range.through ||
          seen.has(row.day) ||
          !metric(row.primary) ||
          !metric(row.keyEvents) ||
          (scoped.provider === "gsc" && row.keyEvents !== null) ||
          (row.primary !== null && !Number.isSafeInteger(row.primary))
        )
          return { status: "unsupported" } as const;
        seen.add(row.day);
      }
      if (seen.size === 0) return { status: "no_data" } as const;
      return {
        status: "available",
        provider: scoped.provider,
        timezone: result.timezone,
        quality: result.quality,
        rows: result.rows.map(({ day, primary, keyEvents }) =>
          scoped.provider === "gsc"
            ? { day, clicks: primary }
            : { day, sessions: primary, keyEvents },
        ),
      } as const;
    } catch {
      return { status: "unavailable" } as const;
    }
  };
}

type SourceDay = { day: string; timezone: string; quality: "complete" | "partial" } & (
  { clicks: number | null } | { sessions: number | null; keyEvents: number | null }
);
interface FixtureBatch extends ReportQuery, Scope {
  revision: number;
  timezone: string;
  rows: readonly SourceDay[];
}
const validCount = (value: number | null) =>
  value === null || (Number.isSafeInteger(value) && value >= 0);

/** Pure fixture validation. The current connection must come from trusted server authorization. */
export function validateGoogleReportCandidate(current: Snapshot, batch: FixtureBatch) {
  const reject = { status: "invalid_candidate" } as const;
  const { from, through } = batch;
  if (
    current.status !== "connected" ||
    !Number.isInteger(current.revision) ||
    current.revision < 1 ||
    current.revision > 2147483647 ||
    current.revision !== batch.revision ||
    current.workspaceId !== batch.workspaceId ||
    current.siteId !== batch.siteId ||
    !validWindow({ from, through }) ||
    from.startsWith("0000-") ||
    through.startsWith("0000-")
  )
    return reject;
  const query = reportQuery(current, { from, through });
  if (
    query?.provider !== batch.provider ||
    query.property !== batch.property ||
    query.filter.kind !== batch.filter.kind ||
    query.filter.value !== batch.filter.value ||
    !/^[A-Za-z][A-Za-z0-9_+/-]{0,99}$/.test(batch.timezone) ||
    batch.rows.length > 31
  )
    return reject;
  try {
    new Intl.DateTimeFormat("en", { timeZone: batch.timezone });
  } catch {
    return reject;
  }
  const rows = [];
  const seen = new Set<string>();
  for (const row of batch.rows) {
    if (
      !Number.isFinite(day(row.day)) ||
      row.day < from ||
      row.day > through ||
      seen.has(row.day) ||
      row.timezone !== batch.timezone ||
      !["complete", "partial"].includes(row.quality)
    )
      return reject;
    seen.add(row.day);
    const provenance = { day: row.day, quality: row.quality };
    if (current.provider === "gsc") {
      if (!("clicks" in row) || "sessions" in row || "keyEvents" in row || !validCount(row.clicks))
        return reject;
      rows.push({ ...provenance, clicks: row.clicks });
    } else {
      if (
        !("sessions" in row) ||
        !("keyEvents" in row) ||
        "clicks" in row ||
        !validCount(row.sessions) ||
        !metric(row.keyEvents)
      )
        return reject;
      rows.push({ ...provenance, sessions: row.sessions, keyEvents: row.keyEvents });
    }
  }
  return {
    status: "candidate",
    workspaceId: current.workspaceId,
    siteId: current.siteId,
    revision: current.revision,
    ...query,
    timezone: batch.timezone,
    rows: rows.sort((a, b) => a.day.localeCompare(b.day)),
    quality:
      rows.length < (day(through) - day(from)) / 86400000 + 1 ||
      rows.some((row) => row.quality === "partial")
        ? "partial"
        : "complete",
  } as const;
}
