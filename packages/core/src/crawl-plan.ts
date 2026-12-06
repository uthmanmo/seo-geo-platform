// Z2.1: crawl planning. Pure logic, no network. Two parts:
//  1. robots.txt per RFC 9309 (https://www.rfc-editor.org/rfc/rfc9309.html, read 2026-12-05):
//     groups by product token (exact merge, else "*"), longest match wins, allow wins a tie,
//     `*` and `$` in paths, 500 KiB parse limit, 4xx = unavailable (allow all),
//     5xx or network error = unreachable (disallow all), at most 5 redirects.
//  2. A URL frontier: normalises URLs, keeps to one origin (the verified site), dedupes,
//     caps pages and depth, and asks robots before handing out a URL.
// Fetching is the caller's job and must go through safeFetch (SSRF checks). Nothing is crawled here.

export const ROBOTS_MAX_BYTES = 500 * 1024;
export const ROBOTS_MAX_REDIRECTS = 5;

interface Rule {
  allow: boolean;
  path: string;
}
export interface RobotsPolicy {
  /** Rules of the applicable group, empty when none applies. */
  rules: Rule[];
  /** True when the whole site is off limits (robots unreachable). */
  disallowAll: boolean;
  /** Crawl-delay in seconds from the applicable group (non-standard, widely used). Absent when none. */
  crawlDelaySec?: number;
}

export const ALLOW_ALL: RobotsPolicy = { rules: [], disallowAll: false };
export const DISALLOW_ALL: RobotsPolicy = { rules: [], disallowAll: true };

/** Map a robots.txt fetch outcome to what the crawler may assume (RFC 9309 2.3.1). */
export function policyFromFetch(
  outcome:
    | { kind: "ok"; body: string }
    | { kind: "status"; status: number }
    | { kind: "network_error" }
    | { kind: "too_many_redirects" },
  productToken: string,
): RobotsPolicy {
  if (outcome.kind === "ok") return parseRobots(outcome.body, productToken);
  if (outcome.kind === "too_many_redirects") return ALLOW_ALL; // MAY treat as unavailable
  if (outcome.kind === "network_error") return DISALLOW_ALL;
  if (outcome.status >= 400 && outcome.status < 500) return ALLOW_ALL;
  return DISALLOW_ALL; // 5xx and anything unexpected: stay out
}

function normPath(p: string): string {
  // Upper-case percent escapes and decode unreserved characters, so /%7efoo equals /~foo.
  return p.replace(/%([0-9a-fA-F]{2})/g, (_m, h: string) => {
    const c = String.fromCharCode(parseInt(h, 16));
    return /[A-Za-z0-9\-._~]/.test(c) ? c : `%${h.toUpperCase()}`;
  });
}

export function parseRobots(body: string, productToken: string): RobotsPolicy {
  const text = body.length > ROBOTS_MAX_BYTES ? body.slice(0, ROBOTS_MAX_BYTES) : body;
  const token = productToken.toLowerCase();
  const exact: Rule[] = [];
  const star: Rule[] = [];
  let hasExact = false;
  let hasStar = false;
  let exactDelay: number | undefined;
  let starDelay: number | undefined;
  let agents: string[] = [];
  let inRules = false;
  for (const raw of text.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (m === null) continue;
    const field = (m[1] ?? "").toLowerCase();
    const value = (m[2] ?? "").trim();
    if (field === "user-agent") {
      if (inRules) {
        agents = [];
        inRules = false;
      }
      agents.push(value.toLowerCase());
      if (value.toLowerCase() === token) hasExact = true;
      if (value === "*") hasStar = true;
    } else if (field === "crawl-delay") {
      inRules = true;
      if (!/^\d{1,5}(\.\d{1,3})?$/.test(value)) continue;
      const sec = Number(value);
      if (agents.includes(token)) exactDelay = sec;
      if (agents.includes("*")) starDelay = sec;
    } else if (field === "allow" || field === "disallow") {
      inRules = true;
      // An empty disallow means allow everything: it adds no rule.
      if (value === "") continue;
      const rule = { allow: field === "allow", path: normPath(value) };
      if (agents.includes(token)) exact.push(rule);
      if (agents.includes("*")) star.push(rule);
    }
  }
  if (hasExact)
    return {
      rules: exact,
      disallowAll: false,
      ...(exactDelay === undefined ? {} : { crawlDelaySec: exactDelay }),
    };
  if (hasStar)
    return {
      rules: star,
      disallowAll: false,
      ...(starDelay === undefined ? {} : { crawlDelaySec: starDelay }),
    };
  return ALLOW_ALL;
}

function pathMatches(pattern: string, target: string): boolean {
  const anchored = pattern.endsWith("$");
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const parts = body.split("*");
  let pos = 0;
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i] ?? "";
    if (i === 0) {
      if (!target.startsWith(part)) return false;
      pos = part.length;
    } else {
      const at = target.indexOf(part, pos);
      if (at < 0) return false;
      pos = at + part.length;
    }
  }
  if (!anchored) return true;
  // With `$` the last part must end the target.
  const last = parts[parts.length - 1] ?? "";
  return parts.length === 1 ? target === body : target.endsWith(last) && target.length >= pos;
}

/** Longest matching rule wins; on equal length allow wins; no match means allowed. */
export function isAllowed(policy: RobotsPolicy, url: string): boolean {
  if (policy.disallowAll) return false;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  const target = normPath(u.pathname + u.search);
  let best: Rule | undefined;
  for (const r of policy.rules) {
    if (!pathMatches(r.path, target)) continue;
    if (
      best === undefined ||
      r.path.length > best.path.length ||
      (r.path.length === best.path.length && r.allow)
    ) {
      best = r;
    }
  }
  return best === undefined ? true : best.allow;
}

/** Same-origin URL in a stable form, or null when it cannot be crawled. */
export function normaliseUrl(href: string, base: string): string | null {
  let u: URL;
  try {
    u = new URL(href, base);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username !== "" || u.password !== "") return null;
  u.hash = "";
  return u.href;
}

export interface FrontierOptions {
  origin: string;
  robots: RobotsPolicy;
  maxPages: number;
  maxDepth: number;
}

export type SkipReason =
  "other_origin" | "invalid" | "duplicate" | "robots" | "depth" | "page_limit";

export class Frontier {
  private readonly queue: { url: string; depth: number }[] = [];
  private readonly seen = new Set<string>();
  private issued = 0;
  readonly skipped: { url: string; reason: SkipReason }[] = [];
  private readonly origin: string;

  constructor(private readonly opts: FrontierOptions) {
    this.origin = new URL(opts.origin).origin;
  }

  /** Add a candidate. Returns true when queued. */
  add(href: string, base: string, depth: number): boolean {
    const url = normaliseUrl(href, base);
    const skip = (reason: SkipReason): false => {
      this.skipped.push({ url: href, reason });
      return false;
    };
    if (url === null) return skip("invalid");
    if (new URL(url).origin !== this.origin) return skip("other_origin");
    if (this.seen.has(url)) return skip("duplicate");
    if (depth > this.opts.maxDepth) return skip("depth");
    if (!isAllowed(this.opts.robots, url)) return skip("robots");
    if (this.seen.size >= this.opts.maxPages) return skip("page_limit");
    this.seen.add(url);
    this.queue.push({ url, depth });
    return true;
  }

  /** Next URL to fetch (breadth first), or undefined when done or the page budget is spent. */
  next(): { url: string; depth: number } | undefined {
    if (this.issued >= this.opts.maxPages) return undefined;
    const item = this.queue.shift();
    if (item !== undefined) this.issued += 1;
    return item;
  }
}
