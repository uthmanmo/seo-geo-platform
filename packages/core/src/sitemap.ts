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

/** Removes <!-- --> comments and unwraps CDATA with indexOf scans (linear). An unclosed one ends the text. */
function strip(xml: string): string {
  let out = "";
  let i = 0;
  for (;;) {
    const c = xml.indexOf("<!--", i);
    const d = xml.indexOf("<![CDATA[", i);
    const next = c === -1 ? d : d === -1 ? c : Math.min(c, d);
    if (next === -1) return out + xml.slice(i);
    out += xml.slice(i, next);
    if (next === c) {
      const end = xml.indexOf("-->", c + 4);
      if (end === -1) return out;
      i = end + 3;
    } else {
      const end = xml.indexOf("]]>", d + 9);
      if (end === -1) return out;
      out += xml.slice(d + 9, end);
      i = end + 3;
    }
  }
}

export function parseSitemap(xml: string, maxUrls: number): SitemapParse {
  const cleaned = strip(xml);
  const lower = cleaned.toLowerCase();
  const kind = lower.includes("<sitemapindex")
    ? "index"
    : lower.includes("<urlset")
      ? "urlset"
      : "unknown";
  if (kind === "unknown") return { kind, locs: [], truncated: false };
  const locs: string[] = [];
  let truncated = false;
  // indexOf scan: every position is visited once, so hostile input cannot cause quadratic work.
  let pos = 0;
  for (;;) {
    const open = lower.indexOf("<loc", pos);
    if (open === -1) break;
    const after = lower.charAt(open + 4);
    if (after !== ">" && after !== " " && after !== "\t" && after !== "\n" && after !== "\r") {
      pos = open + 4;
      continue;
    }
    const gt = lower.indexOf(">", open + 4);
    if (gt === -1) break;
    const close = lower.indexOf("</loc", gt + 1);
    if (close === -1) break;
    if (locs.length >= maxUrls) {
      truncated = true;
      break;
    }
    const loc = decode(cleaned.slice(gt + 1, close).trim());
    if (loc !== "") locs.push(loc);
    pos = close + 5;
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
