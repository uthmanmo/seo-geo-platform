// Z2.4: audit runner. Glues robots.txt + frontier (crawl-plan), on-page checks (html-audit) and a
// result sink, over an INJECTED page fetcher. The runner never opens a connection itself.
// Production fetcher: `safeFetchPage` below, which wraps `safeFetch` (private addresses, bad
// ports, credentials, oversize bodies and too many redirects are refused there). The runner only
// crawls one origin, the one the caller passes, and the caller must pass a VERIFIED site (the
// database refuses a run for an unverified one). No live crawl is wired anywhere yet.
import { isAllowedHost, isAllowedUrl } from "./allowed-host.ts";
import { parseSitemap, sitemapsFromRobots } from "./sitemap.ts";
import { blockedAiCrawlers } from "./geo-readiness.ts";
import { auditHtml, extractLinks, HtmlLimitError } from "./html-audit.ts";
import {
  Frontier,
  isAllowed,
  normaliseUrl,
  policyFromFetch,
  type RobotsPolicy,
} from "./crawl-plan.ts";
import {
  SafeFetchError,
  safeFetch as defaultSafeFetch,
  type SafeFetchOptions,
  type SafeFetchResult,
} from "./net/index.ts";

export interface PageResponse {
  status: number;
  contentType: string;
  body: string;
  /** Final URL after redirects. */
  url: string;
  /** Raw Retry-After header, if the server sent one. Parsed by the runner. */
  retryAfter?: string;
  /** Set when a redirect was refused by policy: the absolute target. It was never requested. */
  refusedRedirect?: string;
}

/** Throws FetchFailure for anything that is not an HTTP answer. */
export type PageFetcher = (url: string) => Promise<PageResponse>;

export class FetchFailure extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "FetchFailure";
  }
}

export interface FindingRecord {
  url: string;
  source: "html" | "cwv" | "robots";
  code: string;
  detail?: string;
}

export interface AuditSink {
  start(): Promise<void>;
  add(findings: FindingRecord[]): Promise<void>;
  /** Optional, best-effort display count. Never used to calculate charges. */
  progress?(pagesChecked: number): Promise<void>;
  finish(result: {
    status: "completed" | "failed" | "canceled";
    pagesFound: number;
    failureCode?: string;
  }): Promise<void>;
}

/** The politeness rules of WO-P1-01E, as one block so they can be passed through unchanged. */
export type Politeness = Pick<
  RunnerOptions,
  "crawlDelayCapMs" | "serverErrorBackoffMs" | "halveOnRateLimit"
>;

export interface RunnerOptions {
  /** Origin of the verified site, e.g. https://example.com */
  origin: string;
  fetchPage: PageFetcher;
  sink: AuditSink;
  /** The crawler's robots.txt product token (an owner decision, passed in, never defaulted here). */
  productToken: string;
  maxPages: number;
  maxDepth: number;
  /** Optional stop signal checked before every page. May read the database (WO-P1-01C). */
  shouldStop?: () => boolean | Promise<boolean>;
  /**
   * Pacing and limits (WO-P1-02B). Every value is OPTIONAL and has NO default here: the numbers are
   * an owner decision and come from config (WO-P1-01D). When a value is absent, that limit is off,
   * which is the old behaviour.
   */
  /** Minimum time between the start of two requests to the site. */
  minDelayMs?: number;
  /** Total run time limit. When it is passed the run ends as failed with `time_limit`. */
  maxRunMs?: number;
  /** Retries for a 429 or 503 answer. Absent: no special handling. 0: stop at the first one. */
  maxRetries?: number;
  /** Longest Retry-After wait the runner accepts. Absent: any wait that fits in maxRunMs. */
  retryAfterMaxMs?: number;
  /**
   * The verified domain (bare name). When set, the run decides its primary host first: if
   * https://<domain>/ leads to the other allowed form (apex or www), that host becomes the origin
   * of the whole run and a `canonical_host_redirect` finding is recorded. A redirect anywhere else
   * is never followed or requested. Absent: `origin` is used as given (old behaviour).
   */
  domain?: string;
  /**
   * Sitemap discovery. Absent: off. Every cap is required and has no default (owner decision).
   * Only sitemap URLs on the run's origin are read; entries on other origins are ignored.
   */
  sitemap?: { maxFiles: number; maxUrls: number; maxDepth: number };
  /**
   * Politeness rules (WO-P1-01E). Each is OPTIONAL and off when absent; the numbers come from config.
   * Longest Crawl-delay from robots.txt that the runner honours, in ms. Longer values are capped to
   * this. Absent: Crawl-delay is ignored.
   */
  crawlDelayCapMs?: number;
  /**
   * Waits before each retry of a 5xx answer (other than 503) or a timeout or network error, e.g.
   * [1000, 4000] is two retries. Absent or empty: no retry. 401, 403 and other 4xx are never retried.
   */
  serverErrorBackoffMs?: number[];
  /**
   * On the first 429 or 503 of the run: halve the request rate (the gap between requests doubles),
   * wait, and retry that request once. A second 429 or 503 ends the run as `rate_limited`.
   * Takes the place of maxRetries when set.
   */
  halveOnRateLimit?: boolean;
  /** Injectable for tests. */
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

/** Thrown inside the runner when a 429 or 503 cannot be waited out. */
class RateLimited extends Error {
  constructor(readonly url: string) {
    super("rate_limited");
  }
}

/** Retry-After as milliseconds: delta seconds or an HTTP date. Null when missing or unreadable. */
export function parseRetryAfter(value: string | undefined, nowMs: number): number | null {
  if (value === undefined) return null;
  const v = value.trim();
  if (/^\d{1,9}$/.test(v)) return Number(v) * 1000;
  if (!/^[A-Za-z]{3}, /.test(v)) return null; // HTTP date only
  const at = Date.parse(v);
  if (Number.isNaN(at)) return null;
  return Math.max(0, at - nowMs);
}

export interface RunSummary {
  status: "completed" | "failed" | "canceled";
  pages: number;
  /** Pages that returned 200 HTML and were analyzed: the only pages that cost credits. */
  analyzedPages: number;
  findings: number;
  failureCode?: string;
}

const safeCode = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .slice(0, 60);

export async function runAudit(o: RunnerOptions): Promise<RunSummary> {
  let origin = new URL(o.origin).origin;
  const now = o.now ?? Date.now;
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const startedAt = now();
  let lastStart: number | null = null;
  let crawlDelayMs = 0;
  let rateFactor = 1;
  let rateLimitHits = 0;
  const timeUp = (): boolean => o.maxRunMs !== undefined && now() - startedAt >= o.maxRunMs;
  /** Paced fetch: waits for minDelayMs, and waits out 429/503 within the limits. */
  const gapMs = (): number => Math.max(o.minDelayMs ?? 0, crawlDelayMs) * rateFactor;
  const wait = async (ms: number): Promise<void> => {
    if (ms > 0) await sleep(ms);
  };
  const timeLeft = (): number =>
    o.maxRunMs === undefined ? Infinity : o.maxRunMs - (now() - startedAt);
  const paced = async (url: string): Promise<PageResponse> => {
    let serverTries = 0;
    for (let attempt = 0; ; attempt += 1) {
      if (lastStart !== null) await wait(lastStart + gapMs() - now());
      lastStart = now();
      let res: PageResponse;
      try {
        res = await o.fetchPage(url);
      } catch (e) {
        const retryable =
          e instanceof FetchFailure && (e.code === "timeout" || e.code === "network_error");
        const backoff = o.serverErrorBackoffMs?.[serverTries];
        if (!retryable || backoff === undefined || backoff > timeLeft()) throw e;
        serverTries += 1;
        await sleep(backoff);
        continue;
      }
      const limited = res.status === 429 || res.status === 503;
      if (limited && o.halveOnRateLimit === true) {
        rateLimitHits += 1;
        if (rateLimitHits > 1) throw new RateLimited(url);
        rateFactor *= 2;
        const asked = parseRetryAfter(res.retryAfter, now());
        const pause = Math.max(asked ?? 0, gapMs());
        if (pause > timeLeft() || (o.retryAfterMaxMs !== undefined && pause > o.retryAfterMaxMs))
          throw new RateLimited(url);
        await wait(pause);
        continue;
      }
      if (!limited && res.status >= 500 && res.status <= 599) {
        const backoff = o.serverErrorBackoffMs?.[serverTries];
        if (backoff !== undefined && backoff <= timeLeft()) {
          serverTries += 1;
          await sleep(backoff);
          continue;
        }
        return res;
      }
      if (o.maxRetries === undefined || !limited) return res;
      if (attempt >= o.maxRetries) throw new RateLimited(url);
      const asked = parseRetryAfter(res.retryAfter, now());
      const pause = asked ?? o.minDelayMs ?? 0;
      if (pause > timeLeft() || (o.retryAfterMaxMs !== undefined && pause > o.retryAfterMaxMs))
        throw new RateLimited(url);
      await sleep(pause);
    }
  };
  let pages = 0;
  let analyzed = 0;
  let total = 0;
  const emit = async (list: FindingRecord[]): Promise<void> => {
    if (list.length === 0) return;
    total += list.length;
    await o.sink.add(list);
  };
  const finish = async (
    status: RunSummary["status"],
    failureCode?: string,
  ): Promise<RunSummary> => {
    await o.sink.finish(
      failureCode === undefined
        ? { status, pagesFound: pages }
        : { status, pagesFound: pages, failureCode },
    );
    return failureCode === undefined
      ? { status, pages, analyzedPages: analyzed, findings: total }
      : { status, pages, analyzedPages: analyzed, findings: total, failureCode };
  };
  await o.sink.start();
  try {
    // 0. Primary host (WO-P1-02C): only when the verified domain is known.
    if (o.domain !== undefined) {
      try {
        const probe = await paced(`${origin}/`);
        const target = probe.refusedRedirect ?? probe.url;
        const targetOrigin = new URL(target).origin;
        if (targetOrigin !== origin && isAllowedUrl(target, o.domain)) {
          origin = targetOrigin;
          await emit([
            {
              url: `${origin}/`,
              source: "html",
              code: "canonical_host_redirect",
              detail: new URL(origin).hostname,
            },
          ]);
        }
      } catch (e) {
        // Rate limit or fetch failure here is handled by the normal steps below.
        if (e instanceof RateLimited) {
          await emit([{ url: `${origin}/`, source: "html", code: "crawl_rate_limited" }]);
          return await finish("failed", "rate_limited");
        }
      }
    }
    // 1. robots.txt, fetched through the same injected fetcher.
    let robots: RobotsPolicy;
    let robotsBody: string | null = null;
    const robotsUrl = `${origin}/robots.txt`;
    try {
      const r = await paced(robotsUrl);
      const redirectedAway = r.refusedRedirect !== undefined || new URL(r.url).origin !== origin;
      if (!redirectedAway && r.status >= 200 && r.status < 300) robotsBody = r.body;
      robots = redirectedAway
        ? policyFromFetch({ kind: "status", status: 404 }, o.productToken) // redirected away: treat as unavailable
        : policyFromFetch(
            r.status >= 200 && r.status < 300
              ? { kind: "ok", body: r.body }
              : { kind: "status", status: r.status },
            o.productToken,
          );
    } catch (e) {
      if (e instanceof RateLimited) {
        await emit([{ url: robotsUrl, source: "robots", code: "crawl_rate_limited" }]);
        return await finish("failed", "rate_limited");
      }
      const code = e instanceof FetchFailure ? e.code : "network_error";
      robots =
        code === "too_many_redirects"
          ? policyFromFetch({ kind: "too_many_redirects" }, o.productToken)
          : policyFromFetch({ kind: "network_error" }, o.productToken);
    }
    if (robots.disallowAll) {
      await emit([{ url: robotsUrl, source: "robots", code: "robots_unreachable" }]);
      return await finish("failed", "robots_unreachable");
    }
    if (o.crawlDelayCapMs !== undefined && robots.crawlDelaySec !== undefined)
      crawlDelayMs = Math.min(robots.crawlDelaySec * 1000, o.crawlDelayCapMs);
    const frontier = new Frontier({ origin, robots, maxPages: o.maxPages, maxDepth: o.maxDepth });
    const discoverSitemaps = async (robotsText: string | null): Promise<string | null> => {
      const cfg = o.sitemap;
      if (cfg === undefined) return null;
      const declared = robotsText === null ? [] : sitemapsFromRobots(robotsText, cfg.maxFiles);
      const sameOrigin = declared.filter((u) => {
        try {
          return new URL(u).origin === origin;
        } catch {
          return false;
        }
      });
      const defaultUrl = `${origin}/sitemap.xml`;
      const queue: { url: string; depth: number }[] = (
        sameOrigin.includes(defaultUrl) ? sameOrigin : [...sameOrigin, defaultUrl]
      ).map((url) => ({ url, depth: 0 }));
      const seenFiles = new Set<string>();
      let fetched = 0;
      let urlBudget = cfg.maxUrls;
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) {
        if (seenFiles.has(item.url) || fetched >= cfg.maxFiles) continue;
        if ((await o.shouldStop?.()) === true || timeUp()) break;
        seenFiles.add(item.url);
        fetched += 1;
        const isDefault = item.url === defaultUrl && !sameOrigin.includes(defaultUrl);
        let res: PageResponse;
        try {
          res = await paced(item.url);
        } catch (e) {
          if (e instanceof RateLimited) {
            await emit([{ url: item.url, source: "robots", code: "crawl_rate_limited" }]);
            return "rate_limited";
          }
          await emit([{ url: item.url, source: "robots", code: "sitemap_unreachable" }]);
          continue;
        }
        const offHost = res.refusedRedirect !== undefined || new URL(res.url).origin !== origin;
        if (offHost || res.status >= 500) {
          await emit([{ url: item.url, source: "robots", code: "sitemap_unreachable" }]);
          continue;
        }
        if (res.status === 404 || res.status === 410) {
          if (isDefault) await emit([{ url: item.url, source: "robots", code: "sitemap_missing" }]);
          else await emit([{ url: item.url, source: "robots", code: "sitemap_unreachable" }]);
          continue;
        }
        if (res.status < 200 || res.status >= 300) {
          await emit([{ url: item.url, source: "robots", code: "sitemap_unreachable" }]);
          continue;
        }
        const parsed = parseSitemap(res.body, Math.max(0, urlBudget));
        if (parsed.kind === "unknown") {
          await emit([{ url: item.url, source: "robots", code: "sitemap_unreachable" }]);
          continue;
        }
        urlBudget -= parsed.locs.length;
        if (parsed.kind === "index") {
          if (item.depth < cfg.maxDepth)
            for (const loc of parsed.locs) queue.push({ url: loc, depth: item.depth + 1 });
          continue;
        }
        for (const loc of parsed.locs) {
          const added = frontier.add(loc, item.url, 1);
          const last = frontier.skipped[frontier.skipped.length - 1];
          if (!added && last?.reason === "robots")
            await emit([{ url: loc, source: "robots", code: "sitemap_url_not_crawlable" }]);
        }
      }
      return null;
    };
    const start = `${origin}/`;
    if (!isAllowed(robots, start)) {
      await emit([{ url: start, source: "robots", code: "start_disallowed" }]);
      return await finish("completed");
    }
    if (robotsBody !== null) {
      const blocked = blockedAiCrawlers(robotsBody, start);
      if (blocked.length > 0)
        await emit(
          blocked.map((token) => ({
            url: robotsUrl,
            source: "robots" as const,
            code: "ai_crawler_blocked",
            detail: token,
          })),
        );
    }
    frontier.add(start, start, 0);
    if (o.sitemap !== undefined) {
      const stop = await discoverSitemaps(robotsBody);
      if (stop !== null) return await finish("failed", stop);
    }
    // 2. Breadth-first crawl.
    for (let item = frontier.next(); item !== undefined; item = frontier.next()) {
      if ((await o.shouldStop?.()) === true) return await finish("canceled");
      // Publish completed attempts before the next attempt, not before the page has been checked.
      // The final result always stores the exact total. Progress is only display telemetry.
      if (!timeUp() && (pages === 1 || (pages > 0 && pages % 10 === 0))) {
        try {
          await o.sink.progress?.(pages);
        } catch {
          // An unavailable progress write must not change the outcome or the credits charged.
        }
      }
      if (timeUp()) {
        await emit([{ url: item.url, source: "html", code: "crawl_time_limit" }]);
        return await finish("failed", "time_limit");
      }
      pages += 1;
      let res: PageResponse;
      try {
        res = await paced(item.url);
      } catch (e) {
        if (e instanceof RateLimited) {
          await emit([{ url: item.url, source: "html", code: "crawl_rate_limited" }]);
          return await finish("failed", "rate_limited");
        }
        const code = e instanceof FetchFailure ? e.code : "network_error";
        await emit([{ url: item.url, source: "html", code: `fetch_${safeCode(code)}` }]);
        continue;
      }
      if (res.refusedRedirect !== undefined || new URL(res.url).origin !== origin) {
        await emit([
          {
            url: item.url,
            source: "html",
            code: "redirect_other_origin",
            detail: new URL(res.refusedRedirect ?? res.url).origin,
          },
        ]);
        continue;
      }
      if (res.status >= 400) {
        await emit([{ url: item.url, source: "html", code: `http_status_${String(res.status)}` }]);
        continue;
      }
      if (res.status < 200 || res.status >= 300) {
        await emit([{ url: item.url, source: "html", code: `http_status_${String(res.status)}` }]);
        continue;
      }
      if (!/^(text\/html|application\/xhtml\+xml)/i.test(res.contentType)) continue;
      try {
        const audit = auditHtml(res.body, res.url);
        analyzed += 1;
        await emit(
          audit.findings.map((f) => ({
            url: item.url,
            source: "html" as const,
            code: f.code,
            ...(f.detail === undefined ? {} : { detail: f.detail.slice(0, 200) }),
          })),
        );
        for (const link of extractLinks(res.body)) {
          const abs = normaliseUrl(link, res.url);
          if (abs !== null) frontier.add(abs, res.url, item.depth + 1);
        }
      } catch (e) {
        if (!(e instanceof HtmlLimitError)) throw e;
        await emit([{ url: item.url, source: "html", code: "html_too_large" }]);
      }
    }
    return await finish("completed");
  } catch (e) {
    // A sink or logic failure: close the run as failed with a fixed code, never the message.
    try {
      await o.sink.finish({ status: "failed", pagesFound: pages, failureCode: "runner_error" });
    } catch {
      /* the run stays open: the job layer must time it out */
    }
    if (e instanceof Error && e.name === "AbortError") throw e;
    return {
      status: "failed",
      pages,
      analyzedPages: analyzed,
      findings: total,
      failureCode: "runner_error",
    };
  }
}

/** Same host name, and the target is https or the same protocol and port as the source. */
export function sameHostRedirect(from: URL, to: URL): boolean {
  if (to.hostname !== from.hostname) return false;
  return to.protocol === "https:" || to.origin === from.origin;
}

/** Follow to any allowed host form of the verified domain, never anywhere else. */
export function allowedHostRedirect(domain: string): (from: URL, to: URL) => boolean {
  return (from, to) =>
    isAllowedHost(to.hostname, domain) && (to.protocol === "https:" || to.origin === from.origin);
}

/** Production fetcher: safeFetch with a fixed user agent and caps. Maps errors to short codes. */
export function safeFetchPage(options: {
  userAgent: string;
  maxBytes: number;
  timeoutMs: number;
  /**
   * Redirect policy. Default: follow only on the same host and only to https (so http to https and
   * a new path work), and refuse everything else BEFORE any request to the target is made. An
   * apex to www hop is refused until the primary-host rule (WO-P1-02C) is built.
   */
  redirect?: SafeFetchOptions["redirect"];
  /**
   * The verified domain. When set (and no explicit redirect is given), a redirect is also followed
   * to the other allowed host form (apex or www), by the shared rule in allowed-host.ts.
   */
  allowedDomain?: string;
  fetch?: (url: string, o: SafeFetchOptions) => Promise<SafeFetchResult>;
}): PageFetcher {
  const f = options.fetch ?? defaultSafeFetch;
  return async (url) => {
    try {
      const r = await f(url, {
        method: "GET",
        headers: {
          "user-agent": options.userAgent,
          accept: "text/html,application/xhtml+xml,text/plain;q=0.5",
        },
        maxBytes: options.maxBytes,
        timeoutMs: options.timeoutMs,
        maxRedirects: 5,
        redirect:
          options.redirect ??
          (options.allowedDomain === undefined
            ? sameHostRedirect
            : allowedHostRedirect(options.allowedDomain)),
      });
      return {
        status: r.status,
        contentType: r.headers["content-type"] ?? "",
        body: r.body.toString("utf8"),
        url: r.url,
        ...(r.headers["retry-after"] === undefined ? {} : { retryAfter: r.headers["retry-after"] }),
        ...(r.refusedRedirect === undefined ? {} : { refusedRedirect: r.refusedRedirect }),
      };
    } catch (e) {
      throw new FetchFailure(e instanceof SafeFetchError ? e.code : "network_error");
    }
  };
}
