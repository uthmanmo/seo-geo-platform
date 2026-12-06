// Small internal sitemap parser (WO-P1-02C). No XML library: only <loc> values are read, entities
// are decoded for the five XML escapes, nothing is evaluated, no DTD or external entity is ever
// loaded. Every cap is passed in by the caller (no default numbers here).

export interface SitemapParse {
  kind: "index" | "urlset" | "unknown";
  locs: string[];
  /** True when more entries existed than `maxUrls`. */
  truncated: boolean;
}

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
};

const decode = (s: string): string =>
  s.replace(/&(?:amp|lt|gt|quot|apos);/g, (m) => ENTITIES[m] ?? m);

export function parseSitemap(xml: string, maxUrls: number): SitemapParse {
  const cleaned = xml.replace(/<!--[\s\S]*?-->/g, "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  const kind = /<sitemapindex\b/i.test(cleaned)
    ? "index"
    : /<urlset\b/i.test(cleaned)
      ? "urlset"
      : "unknown";
  if (kind === "unknown") return { kind, locs: [], truncated: false };
  const locs: string[] = [];
  let truncated = false;
  const re = /<loc\b[^>]*>([\s\S]*?)<\/loc\s*>/gi;
  for (let m = re.exec(cleaned); m !== null; m = re.exec(cleaned)) {
    if (locs.length >= maxUrls) {
      truncated = true;
      break;
    }
    const loc = decode((m[1] ?? "").trim());
    if (loc !== "") locs.push(loc);
  }
  return { kind, locs, truncated };
}

/** `Sitemap:` lines of a robots.txt body (case-insensitive, absolute URLs only). */
export function sitemapsFromRobots(robots: string, maxCount: number): string[] {
  const out: string[] = [];
  for (const line of robots.split(/\r?\n/)) {
    const m = /^\s*sitemap\s*:\s*(\S+)/i.exec(line);
    if (m?.[1] !== undefined && /^https?:\/\//i.test(m[1]) && !out.includes(m[1])) out.push(m[1]);
    if (out.length >= maxCount) break;
  }
  return out;
}
