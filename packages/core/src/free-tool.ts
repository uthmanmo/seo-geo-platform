// US-1.5: the free public AI-readiness check for ONE page. Pure apart from the injected fetcher
// (production passes safeFetchPage, the SSRF-safe transport). Reuses auditHtml, the finding
// severities and the AI-crawler robots check; nothing here re-implements an analyzer.
import { classifyIp, isBlockedHostname } from "./net/ip.ts";
import { auditHtml } from "./html-audit.ts";
import { FINDING_META } from "./audit-report.ts";
import { blockedAiCrawlers } from "./geo-readiness.ts";
import type { PageFetcher } from "./audit-runner.ts";

export interface FreeToolFindingLine {
  code: string;
  count: number;
}

export interface FreeToolOutcome {
  score: number;
  findings: FreeToolFindingLine[];
  blockedAiCrawlers: string[];
  finalUrl: string;
  fetchedAt: string;
}

export type FreeToolErrorCode = "invalid_url" | "unreachable" | "not_html";

export class FreeToolError extends Error {
  constructor(readonly code: FreeToolErrorCode) {
    super(code);
    this.name = "FreeToolError";
  }
}

/** Points taken off 100 per finding, by the audit's own severity label. Presentation only. */
const DEDUCTION = { high: 20, medium: 8, low: 3, info: 0 } as const;

/**
 * The URL the tool will fetch, or null. Only public http(s) pages: no credentials, only the default
 * ports, no IP literal in a blocked range, no internal host name. The fetcher re-checks DNS.
 */
export function normalizeToolUrl(input: string): string | null {
  const text = input.trim();
  if (text.length < 4 || text.length > 2048) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`;
  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username !== "" || u.password !== "") return null;
  if (u.port !== "") return null; // the URL parser drops default ports, so any left is custom
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const isLiteral = /^[0-9.]+$/.test(host) || host.includes(":");
  if (isLiteral ? !classifyIp(host).allowed : isBlockedHostname(host)) return null;
  u.hash = "";
  return u.toString();
}

/** Run the one-page check. Throws FreeToolError with a short code; never leaks fetch detail. */
export async function checkAiReadiness(
  url: string,
  fetchPage: PageFetcher,
  now: () => Date = () => new Date(),
): Promise<FreeToolOutcome> {
  const normalized = normalizeToolUrl(url);
  if (normalized === null) throw new FreeToolError("invalid_url");
  let page;
  try {
    page = await fetchPage(normalized);
  } catch {
    throw new FreeToolError("unreachable");
  }
  if (page.refusedRedirect !== undefined || page.status >= 400) {
    throw new FreeToolError("unreachable");
  }
  if (!/html|xml/i.test(page.contentType)) throw new FreeToolError("not_html");
  const finalUrl = page.url;
  const { findings } = auditHtml(page.body, finalUrl);
  const counts = new Map<string, number>();
  for (const f of findings) counts.set(f.code, (counts.get(f.code) ?? 0) + 1);

  let robots = "";
  try {
    const r = await fetchPage(new URL("/robots.txt", finalUrl).toString());
    if (r.status === 200) robots = r.body;
  } catch {
    robots = "";
  }
  const blocked = blockedAiCrawlers(robots, finalUrl);
  if (blocked.length > 0) counts.set("ai_crawler_blocked", 1);

  let score = 100;
  for (const code of counts.keys()) {
    const sev = FINDING_META[code]?.severity ?? "info";
    score -= DEDUCTION[sev];
  }
  return {
    score: Math.max(0, score),
    findings: [...counts]
      .map(([code, count]) => ({ code, count }))
      .sort((a, b) => a.code.localeCompare(b.code)),
    blockedAiCrawlers: blocked,
    finalUrl,
    fetchedAt: now().toISOString(),
  };
}
