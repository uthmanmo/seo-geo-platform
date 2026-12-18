import { createHash } from "node:crypto";

interface Cohort {
  id: string;
  revision: string;
  locale: string;
  market: string;
  device: "desktop" | "mobile";
  engine: string;
  sourceVersion: string;
  curveVersion: string;
  match: "exact_host";
  hosts: readonly string[];
  keywords: readonly { id: string; label: string; weight: number }[];
  weightMode: "equal" | "fixture_volume";
  /** Integer model weights for organic positions 1 through depth, not measured CTR. */
  curve: readonly number[];
  minimumCoverageBps: number;
}
interface Snapshot {
  cohortId: string;
  cohortRevision: string;
  sourceVersion: string;
  day: string;
  observations: readonly {
    keywordId: string;
    status: "observed" | "failed";
    results: readonly { host: string; position: number; kind: "organic" | "paid" | "special" }[];
  }[];
}
const hostPattern =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const validInt = (n: number, min: number, max: number) =>
  Number.isSafeInteger(n) && n >= min && n <= max;
const validDay = (d: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d.startsWith("0000-")) return false;
  const time = Date.parse(`${d}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === d;
};

/** Pure model over a fixed set of tracked domains. No rank collection or estimates of visits. */
export function shareOfVoiceFixture(cohort: Cohort, snapshot: Snapshot) {
  const invalid = { status: "invalid_fixture" } as const;
  const { curve, keywords, hosts, weightMode } = cohort;
  if (
    !cohort.id ||
    !cohort.revision ||
    !cohort.sourceVersion ||
    !cohort.curveVersion ||
    !cohort.locale ||
    !cohort.market ||
    !cohort.engine ||
    snapshot.cohortId !== cohort.id ||
    snapshot.cohortRevision !== cohort.revision ||
    snapshot.sourceVersion !== cohort.sourceVersion ||
    !validDay(snapshot.day) ||
    !validInt(cohort.minimumCoverageBps, 1, 10_000) ||
    !validInt(keywords.length, 1, 1000) ||
    !validInt(hosts.length, 2, 50) ||
    !validInt(curve.length, 1, 100) ||
    new Set(hosts).size !== hosts.length ||
    hosts.some((h) => !hostPattern.test(h)) ||
    curve.some((n, i) => !validInt(n, 0, 10_000) || n > (curve[i - 1] ?? 10_000)) ||
    !curve[0] ||
    snapshot.observations.length > keywords.length
  )
    return invalid;
  const labels = new Set<string>();
  const weights = new Map<string, number>();
  const normalizedKeywords = new Map<string, string>();
  for (const k of keywords) {
    const key = k.label.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
    if (
      !key ||
      key.length > 512 ||
      !k.id ||
      labels.has(key) ||
      weights.has(k.id) ||
      !validInt(k.weight, 1, weightMode === "equal" ? 1 : 1_000_000)
    )
      return invalid;
    labels.add(key);
    weights.set(k.id, k.weight);
    normalizedKeywords.set(k.id, key);
  }
  const scores = new Map<string, number>(hosts.map((host) => [host, 0]));
  const seen = new Set<string>();
  const includedKeywordIds: string[] = [];
  for (const observation of snapshot.observations) {
    const weight = weights.get(observation.keywordId);
    if (
      weight === undefined ||
      seen.has(observation.keywordId) ||
      observation.results.length > 1000
    )
      return invalid;
    seen.add(observation.keywordId);
    if (observation.status === "failed") {
      if (observation.results.length) return invalid;
      continue;
    }
    includedKeywordIds.push(observation.keywordId);
    const best = new Map<string, number>();
    for (const row of observation.results) {
      if (row.kind !== "organic") continue;
      if (!hostPattern.test(row.host) || !validInt(row.position, 1, curve.length)) return invalid;
      if (!scores.has(row.host)) continue;
      if (row.position < (best.get(row.host) ?? Infinity)) best.set(row.host, row.position);
    }
    for (const [host, rank] of best)
      scores.set(host, (scores.get(host) ?? 0) + weight * (curve[rank - 1] ?? 0));
  }
  const coverage = { included: includedKeywordIds.length, expected: keywords.length };
  const trace = {
    cohortId: cohort.id,
    revision: cohort.revision,
    cohortFingerprint: createHash("sha256")
      .update(
        JSON.stringify([
          cohort.locale,
          cohort.market,
          cohort.engine,
          cohort.device,
          cohort.match,
          cohort.sourceVersion,
          cohort.curveVersion,
          [...hosts].sort(),
          [...weights]
            .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
            .map(([id, weight]) => [id, normalizedKeywords.get(id), weight]),
          weightMode,
          curve,
          cohort.minimumCoverageBps,
        ]),
      )
      .digest("hex"),
    sourceVersion: cohort.sourceVersion,
    curveVersion: cohort.curveVersion,
    locale: cohort.locale,
    market: cohort.market,
    engine: cohort.engine,
    device: cohort.device,
    match: cohort.match,
    day: snapshot.day,
    depth: curve.length,
    weightMode,
    minimumCoverageBps: cohort.minimumCoverageBps,
    coverage,
    includedKeywordIds: includedKeywordIds.sort(),
    trackedHosts: [...hosts],
  };
  if (coverage.included * 10_000 < coverage.expected * cohort.minimumCoverageBps)
    return { status: "insufficient_coverage", trace } as const;
  const denominator = [...scores.values()].reduce((sum, n) => sum + n, 0);
  return {
    status: "calculated",
    grain: "share_among_tracked_domains",
    trace,
    denominator,
    domains: [...scores].map(([host, numerator]) => ({
      host,
      numerator,
      share: denominator === 0 ? null : numerator / denominator,
    })),
  } as const;
}

type ModelResult = ReturnType<typeof shareOfVoiceFixture>;

/** Compare modeled shares only when both fixture results use the exact same observed cohort. */
export function compareShareOfVoiceFixtures(recent: ModelResult, prior: ModelResult) {
  const incompatible = { status: "not_comparable" } as const;
  if (recent.status !== "calculated" || prior.status !== "calculated") return incompatible;
  const now = recent.trace;
  const before = prior.trace;
  if (
    now.day <= before.day ||
    now.cohortId !== before.cohortId ||
    now.revision !== before.revision ||
    now.cohortFingerprint !== before.cohortFingerprint ||
    recent.denominator === 0 ||
    prior.denominator === 0 ||
    now.includedKeywordIds.length !== before.includedKeywordIds.length ||
    !now.includedKeywordIds.every((id, i) => id === before.includedKeywordIds[i])
  )
    return incompatible;
  const changes = [];
  for (const current of recent.domains) {
    const previous = prior.domains.find(({ host }) => host === current.host);
    if (current.share === null || previous?.share == null) return incompatible;
    changes.push({ host: current.host, shareChange: current.share - previous.share });
  }
  return { status: "compared", from: before.day, through: now.day, changes } as const;
}
