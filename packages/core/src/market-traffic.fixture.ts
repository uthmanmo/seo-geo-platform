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
