// Keyword rank tracking (item 10, backend only, pure, dormant). Turns stored weekly rank observations
// into per-keyword changes and a summary. No provider is called and nothing is invented: a keyword with
// no observation is reported as such, and "not ranked" (null position) is different from "no data".
// Position is 1-based within the organic results that were checked; null means the site was not found in them.
import { isAllowedUrl } from "./allowed-host.ts";

export interface RankObservation {
  keywordId: string;
  /** ISO week, for example 2026-W50. Compared as text, which sorts correctly. */
  week: string;
  /** 1-based position of the site, or null when it was not in the checked results. */
  position: number | null;
}

/** 1-based position of the first result on the verified domain (or its www form), or null. */
export function positionInResults(
  results: readonly { url: string }[],
  domain: string,
): number | null {
  const index = results.findIndex((r) => isAllowedUrl(r.url, domain));
  return index === -1 ? null : index + 1;
}

export type RankDirection = "new" | "up" | "down" | "same" | "gained" | "lost" | "not_ranked";

export interface RankChange {
  direction: RankDirection;
  /** Positions moved. Positive means better (closer to 1). 0 when not computable. */
  delta: number;
}

/**
 * Change from the previous observed week to the latest.
 * `undefined` previous means there was no earlier observation ("new").
 * null means the site was not ranked that week.
 */
export function rankChange(previous: number | null | undefined, latest: number | null): RankChange {
  if (previous === undefined)
    return { direction: latest === null ? "not_ranked" : "new", delta: 0 };
  if (previous === null && latest === null) return { direction: "not_ranked", delta: 0 };
  if (previous === null) return { direction: "gained", delta: 0 };
  if (latest === null) return { direction: "lost", delta: 0 };
  if (latest === previous) return { direction: "same", delta: 0 };
  return { direction: latest < previous ? "up" : "down", delta: previous - latest };
}

export interface KeywordRank {
  keywordId: string;
  /** Latest week with data, or null when the keyword has no observation. */
  week: string | null;
  position: number | null;
  change: RankChange | null;
}

export interface RankSummary {
  keywords: KeywordRank[];
  counts: {
    tracked: number;
    withData: number;
    top3: number;
    top10: number;
    notRanked: number;
    improved: number;
    declined: number;
  };
}

function validPosition(p: number | null): boolean {
  return p === null || (Number.isInteger(p) && p >= 1);
}

/** Summary for the given keyword ids, in the order given. Observations for other keywords are ignored. */
export function summarizeRanks(
  keywordIds: readonly string[],
  observations: readonly RankObservation[],
): RankSummary {
  const byKeyword = new Map<string, RankObservation[]>();
  for (const o of observations) {
    if (!validPosition(o.position)) continue;
    const list = byKeyword.get(o.keywordId) ?? [];
    list.push(o);
    byKeyword.set(o.keywordId, list);
  }
  const counts = {
    tracked: keywordIds.length,
    withData: 0,
    top3: 0,
    top10: 0,
    notRanked: 0,
    improved: 0,
    declined: 0,
  };
  const keywords = keywordIds.map((keywordId): KeywordRank => {
    const list = [...(byKeyword.get(keywordId) ?? [])].sort((a, b) =>
      a.week < b.week ? 1 : a.week > b.week ? -1 : 0,
    );
    // One observation per week counts: the first of a duplicate week (after sorting) wins, deterministically.
    const weeks: RankObservation[] = [];
    for (const o of list) if (weeks.at(-1)?.week !== o.week) weeks.push(o);
    const latest = weeks[0];
    if (latest === undefined) return { keywordId, week: null, position: null, change: null };
    counts.withData += 1;
    const change = rankChange(
      weeks[1] === undefined ? undefined : weeks[1].position,
      latest.position,
    );
    if (latest.position === null) counts.notRanked += 1;
    else {
      if (latest.position <= 3) counts.top3 += 1;
      if (latest.position <= 10) counts.top10 += 1;
    }
    if (change.direction === "up" || change.direction === "gained") counts.improved += 1;
    if (change.direction === "down" || change.direction === "lost") counts.declined += 1;
    return { keywordId, week: latest.week, position: latest.position, change };
  });
  return { keywords, counts };
}
