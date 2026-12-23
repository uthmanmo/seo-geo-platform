// Recommendations linked to AI citations (design: docs/architecture/citation-recommendations.md).
// Pure. Inputs are plain records, so the same code works on fixtures today and on stored provider
// answers later. No AI provider is called here and no citation data is invented: with no
// observations the result says so (`dataState: "no_citation_data"`), and an engine that returned no
// sources is reported as `no_sources`, never guessed.
import { areaFor, metaFor, type Area, type Severity } from "./audit-report.js";

export interface CitationObservation {
  promptId: string;
  engine: string;
  /** False when the engine/provider returned no sources at all for this answer. */
  engineReturnsSources: boolean;
  /** Source URLs the answer cited or listed. Empty when none. */
  sources: readonly CitedSource[];
  /** Optional page on the site that targets this prompt. Only set when the owner/user mapped it. */
  targetUrl?: string;
}

export interface CitedSource {
  url: string;
  /** "cited" = used in the answer text, "listed" = shown beside it. Unknown when the provider cannot tell. */
  kind: "cited" | "listed" | "unknown";
}

export interface PageFinding {
  url: string;
  code: string;
}

export type DataState = "no_citation_data" | "partial" | "complete";

export interface BeatingSource {
  /** Normalized URL (tracking params and fragment removed). */
  url: string;
  host: string;
  /** Engines that cited it for this prompt. */
  engines: string[];
}

export interface PromptGap {
  promptId: string;
  /** "no_sources": no engine returned sources, so no gap can be stated. */
  state: "site_cited" | "gap" | "no_sources";
  siteCitedBy: string[];
  beatingSources: BeatingSource[];
  enginesWithoutSources: string[];
}

export interface PageToFix {
  url: string;
  /** How the page was linked: an explicit mapping, or the site's own findings with no prompt link. */
  link: "mapped_to_prompt";
  promptIds: string[];
  findings: { code: string; area: Area; severity: Severity }[];
}

export interface CitationRecommendations {
  dataState: DataState;
  prompts: PromptGap[];
  pagesToFix: PageToFix[];
  /** Findings on mapped pages are listed; findings elsewhere stay in the plain audit report. */
  unmappedGapPrompts: string[];
}

const TRACKING = /^(utm_|fbclid$|gclid$|msclkid$|mc_cid$|mc_eid$|ref$|ref_src$)/i;

/** Lower-case host without www, tracking params and fragment dropped, trailing slash trimmed. Null when not http(s). */
export function normalizeSourceUrl(raw: string): { url: string; host: string } | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  const kept = [...u.searchParams.entries()].filter(([k]) => !TRACKING.test(k));
  kept.sort(([a], [b]) => a.localeCompare(b));
  const qs = new URLSearchParams(kept).toString();
  const path = u.pathname.length > 1 ? u.pathname.replace(/\/+$/, "") : "";
  return { url: `${host}${path}${qs === "" ? "" : `?${qs}`}`, host };
}

function isSiteHost(host: string, siteHost: string): boolean {
  const s = siteHost.toLowerCase().replace(/^www\./, "");
  return host === s || host.endsWith(`.${s}`);
}

export function buildCitationRecommendations(input: {
  siteHost: string;
  observations: readonly CitationObservation[];
  findings: readonly PageFinding[];
  /** Areas whose findings can plausibly affect being cited. From config; the caller decides. */
  relevantAreas: readonly Area[];
}): CitationRecommendations {
  const byPrompt = new Map<string, CitationObservation[]>();
  for (const o of input.observations) {
    const list = byPrompt.get(o.promptId) ?? [];
    list.push(o);
    byPrompt.set(o.promptId, list);
  }

  const prompts: PromptGap[] = [];
  for (const [promptId, obs] of [...byPrompt].sort(([a], [b]) => a.localeCompare(b))) {
    const siteCitedBy = new Set<string>();
    const beating = new Map<string, { host: string; engines: Set<string> }>();
    const noSources = new Set<string>();
    for (const o of obs) {
      if (!o.engineReturnsSources) {
        noSources.add(o.engine);
        continue;
      }
      for (const s of o.sources) {
        const n = normalizeSourceUrl(s.url);
        if (n === null) continue;
        if (isSiteHost(n.host, input.siteHost)) {
          siteCitedBy.add(o.engine);
        } else {
          const e = beating.get(n.url) ?? { host: n.host, engines: new Set<string>() };
          e.engines.add(o.engine);
          beating.set(n.url, e);
        }
      }
    }
    const sourced = obs.some((o) => o.engineReturnsSources);
    const state: PromptGap["state"] = !sourced
      ? "no_sources"
      : siteCitedBy.size > 0
        ? "site_cited"
        : beating.size > 0
          ? "gap"
          : "no_sources";
    prompts.push({
      promptId,
      state,
      siteCitedBy: [...siteCitedBy].sort(),
      // Only prompts where the site was not cited list competing sources as "beating" it.
      beatingSources:
        state === "gap"
          ? [...beating]
              .map(([url, v]) => ({ url, host: v.host, engines: [...v.engines].sort() }))
              .sort((a, b) => b.engines.length - a.engines.length || a.url.localeCompare(b.url))
          : [],
      enginesWithoutSources: [...noSources].sort(),
    });
  }

  // Pages to fix: only a page the prompt was explicitly mapped to, and only on gap prompts.
  const gapIds = new Set(prompts.filter((p) => p.state === "gap").map((p) => p.promptId));
  const relevant = new Set<Area>(input.relevantAreas);
  const pageToPrompts = new Map<string, Set<string>>();
  const unmapped = new Set<string>(gapIds);
  for (const o of input.observations) {
    if (o.targetUrl === undefined || !gapIds.has(o.promptId)) continue;
    const n = normalizeSourceUrl(o.targetUrl);
    if (n === null || !isSiteHost(n.host, input.siteHost)) continue;
    const set = pageToPrompts.get(n.url) ?? new Set<string>();
    set.add(o.promptId);
    pageToPrompts.set(n.url, set);
    unmapped.delete(o.promptId);
  }
  const findingsByPage = new Map<string, Map<string, PageToFix["findings"][number]>>();
  for (const f of input.findings) {
    const n = normalizeSourceUrl(f.url);
    if (n === null || !pageToPrompts.has(n.url)) continue;
    const area = areaFor(f.code);
    if (!relevant.has(area)) continue;
    const m = findingsByPage.get(n.url) ?? new Map<string, PageToFix["findings"][number]>();
    m.set(f.code, { code: f.code, area, severity: metaFor(f.code).severity });
    findingsByPage.set(n.url, m);
  }
  const pagesToFix: PageToFix[] = [...pageToPrompts]
    .map(([url, ids]) => ({
      url,
      link: "mapped_to_prompt" as const,
      promptIds: [...ids].sort(),
      findings: [...(findingsByPage.get(url)?.values() ?? [])].sort((a, b) =>
        a.code.localeCompare(b.code),
      ),
    }))
    .sort((a, b) => a.url.localeCompare(b.url));

  const dataState: DataState =
    input.observations.length === 0
      ? "no_citation_data"
      : prompts.some((p) => p.state === "no_sources")
        ? "partial"
        : "complete";
  return { dataState, prompts, pagesToFix, unmappedGapPrompts: [...unmapped].sort() };
}
