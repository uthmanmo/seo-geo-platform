// GEO recommendations engine (backend only, pure). Turns the weekly tracking history of a workspace into
// a short, ordered list of recommendation CODES with evidence numbers. No customer copy lives here: a
// later UI maps each code to text (that UI and its strings need the owner's approval). No provider is
// called and no number is invented: a prompt with no stored result gets `no_data`, never a guess.
// Engine ids are internal and are never returned; only counts of engines are.
export interface RecPrompt {
  id: string;
  active: boolean;
}

export interface RecResult {
  promptId: string;
  /** ISO week, for example 2026-W50. Compared as text, which sorts correctly. */
  week: string;
  /** Internal engine id. Used only to count; never returned. */
  engine: string;
  mentioned: boolean;
  sources: readonly { url: string }[];
}

export type RecCode =
  | "no_data"
  | "not_mentioned_yet"
  | "never_mentioned"
  | "lost_visibility"
  | "declining"
  | "partial_coverage"
  | "improving"
  | "maintain";

export type RecPriority = "high" | "medium" | "low";

export interface Recommendation {
  code: RecCode;
  priority: RecPriority;
  promptId: string;
  evidence: {
    /** Weeks with at least one stored result for this prompt. */
    weeksWithData: number;
    /** Latest week with data, or null. */
    latestWeek: string | null;
    /** Share of samples that mentioned the target in the latest week, 0 to 1, or null with no data. */
    latestRate: number | null;
    /** Same for the week before the latest one with data, or null. */
    previousRate: number | null;
    /** Engines that did not mention the target in the latest week. A count, never names. */
    enginesMissing: number;
    /** Hosts most often listed as sources in the latest week, at most 3 (links the user can open). */
    topSourceHosts: string[];
  };
}

export interface RecommendationReport {
  /** Latest-week mention rate over all active prompts with data, 0 to 1, or null with no data. */
  overallLatestRate: number | null;
  recommendations: Recommendation[];
  counts: Record<RecCode, number>;
}

const PRIORITY: Record<RecCode, RecPriority> = {
  lost_visibility: "high",
  never_mentioned: "high",
  declining: "medium",
  not_mentioned_yet: "medium",
  partial_coverage: "medium",
  no_data: "low",
  improving: "low",
  maintain: "low",
};
const PRIORITY_ORDER: Record<RecPriority, number> = { high: 0, medium: 1, low: 2 };

function hostOf(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

function rate(rows: readonly RecResult[]): number | null {
  if (rows.length === 0) return null;
  return rows.filter((r) => r.mentioned).length / rows.length;
}

function classify(
  weeks: number,
  latest: number | null,
  previous: number | null,
  ever: boolean,
): RecCode {
  if (latest === null) return "no_data";
  if (weeks === 1 && latest === 0) return "not_mentioned_yet";
  if (latest === 0) return ever ? "lost_visibility" : "never_mentioned";
  if (previous !== null && latest < previous) return "declining";
  if (latest < 1) return "partial_coverage";
  if (previous !== null && latest > previous) return "improving";
  return "maintain";
}

/** Builds the report. Inactive prompts are skipped. The order is stable: priority, then code, then prompt id. */
export function buildGeoRecommendations(
  prompts: readonly RecPrompt[],
  results: readonly RecResult[],
): RecommendationReport {
  const counts: Record<RecCode, number> = {
    no_data: 0,
    not_mentioned_yet: 0,
    never_mentioned: 0,
    lost_visibility: 0,
    declining: 0,
    partial_coverage: 0,
    improving: 0,
    maintain: 0,
  };
  const out: Recommendation[] = [];
  let latestMentioned = 0;
  let latestSamples = 0;
  for (const prompt of prompts) {
    if (!prompt.active) continue;
    const rows = results.filter((r) => r.promptId === prompt.id);
    const weeks = [...new Set(rows.map((r) => r.week))].sort();
    const latestWeek = weeks.at(-1) ?? null;
    const prevWeek = weeks.at(-2) ?? null;
    const latestRows = rows.filter((r) => r.week === latestWeek);
    const latestRate = rate(latestRows);
    const previousRate = prevWeek === null ? null : rate(rows.filter((r) => r.week === prevWeek));
    const ever = rows.some((r) => r.mentioned);
    const code = classify(weeks.length, latestRate, previousRate, ever);
    const hostCounts = new Map<string, number>();
    for (const r of latestRows) {
      for (const host of new Set(r.sources.map((s) => hostOf(s.url)))) {
        if (host !== null) hostCounts.set(host, (hostCounts.get(host) ?? 0) + 1);
      }
    }
    const topSourceHosts = [...hostCounts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 3)
      .map(([host]) => host);
    latestMentioned += latestRows.filter((r) => r.mentioned).length;
    latestSamples += latestRows.length;
    counts[code] += 1;
    out.push({
      code,
      priority: PRIORITY[code],
      promptId: prompt.id,
      evidence: {
        weeksWithData: weeks.length,
        latestWeek,
        latestRate,
        previousRate,
        enginesMissing: latestRows.filter((r) => !r.mentioned).length,
        topSourceHosts,
      },
    });
  }
  out.sort(
    (a, b) =>
      PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] ||
      a.code.localeCompare(b.code) ||
      a.promptId.localeCompare(b.promptId),
  );
  return {
    overallLatestRate: latestSamples === 0 ? null : latestMentioned / latestSamples,
    recommendations: out,
    counts,
  };
}
