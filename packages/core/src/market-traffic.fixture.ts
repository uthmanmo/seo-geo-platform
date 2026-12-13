interface Scope {
  workspaceId: string;
  subjectId: string;
  market: string;
  device: string;
  interval: string;
  revision: number;
}
interface Snapshot extends Scope {
  source: string;
  coverage: string;
  band: { lower: number; upper: number } | null;
}

/** Internal fictional estimate contract. It cannot read or replace first-party analytics. */
export function readFictionalMarketTraffic(scope: Scope, snapshot: Snapshot) {
  const { workspaceId, subjectId, market, device, interval, revision } = scope;
  if (
    !workspaceId ||
    !subjectId ||
    !market ||
    !device ||
    !interval ||
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    workspaceId !== snapshot.workspaceId ||
    subjectId !== snapshot.subjectId ||
    market !== snapshot.market ||
    device !== snapshot.device ||
    interval !== snapshot.interval ||
    revision !== snapshot.revision
  )
    return { status: "scope_mismatch" } as const;
  if (snapshot.source !== "fictional_estimate") return { status: "wrong_source" } as const;
  if (snapshot.coverage !== "covered")
    return {
      status: "not_available",
      reason: snapshot.coverage === "stale" ? "stale" : "uncovered",
    } as const;
  const band = snapshot.band;
  if (
    !band ||
    !Number.isSafeInteger(band.lower) ||
    !Number.isSafeInteger(band.upper) ||
    band.lower < 0 ||
    band.upper <= band.lower
  )
    return { status: "invalid_band" } as const;
  return {
    status: "available",
    source: "fictional_estimate",
    metric: "estimated_visits",
    band: { lower: band.lower, upper: band.upper },
  } as const;
}

/** Compare adjacent calendar-month labels without interpreting bands as measurements. */
export function compareFictionalMarketTraffic(scope: Scope, earlier: Snapshot, later: Snapshot) {
  const unavailable = { status: "not_comparable" } as const;
  const parts = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(scope.interval);
  if (!parts || parts[1] === "0000") return unavailable;
  const month = Number(parts[2]);
  const nextYear = Number(parts[1]) + (month === 12 ? 1 : 0);
  if (nextYear > 9999) return unavailable;
  const nextInterval = `${String(nextYear).padStart(4, "0")}-${String(month === 12 ? 1 : month + 1).padStart(2, "0")}`;
  const a = readFictionalMarketTraffic(scope, earlier);
  const b = readFictionalMarketTraffic({ ...scope, interval: nextInterval }, later);
  if (a.status !== "available" || b.status !== "available") return unavailable;
  return {
    status: "available",
    source: a.source,
    metric: a.metric,
    direction:
      b.band.lower > a.band.upper ? "up" : b.band.upper < a.band.lower ? "down" : "indeterminate",
    earlier: { interval: scope.interval, band: a.band },
    later: { interval: nextInterval, band: b.band },
  } as const;
}
