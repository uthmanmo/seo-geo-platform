// Z2.4: audit runner. Glues robots.txt + frontier (crawl-plan), on-page checks (html-audit) and a
// result sink, over an INJECTED page fetcher. The runner never opens a connection itself.
// Production fetcher: `safeFetchPage` below, which wraps `safeFetch` (private addresses, bad
// ports, credentials, oversize bodies and too many redirects are refused there). The runner only
// crawls one origin, the one the caller passes, and the caller must pass a VERIFIED site (the
// database refuses a run for an unverified one). No live crawl is wired anywhere yet.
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
  finish(result: {
    status: "completed" | "failed" | "canceled";
    pagesFound: number;
    failureCode?: string;
  }): Promise<void>;
}

export interface RunnerOptions {
  /** Origin of the verified site, e.g. https://example.com */
  origin: string;
  fetchPage: PageFetcher;
  sink: AuditSink;
  /** The crawler's robots.txt product token (an owner decision, passed in, never defaulted here). */
  productToken: string;
  maxPages: number;
  maxDepth: number;
  /** Optional stop signal checked before every page. */
  shouldStop?: () => boolean;
}

export interface RunSummary {
  status: "completed" | "failed" | "canceled";
  pages: number;
  findings: number;
  failureCode?: string;
}

const safeCode = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .slice(0, 60);

export async function runAudit(o: RunnerOptions): Promise<RunSummary> {
  const origin = new URL(o.origin).origin;
  let pages = 0;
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
      ? { status, pages, findings: total }
      : { status, pages, findings: total, failureCode };
  };
  await o.sink.start();
  try {
    // 1. robots.txt, fetched through the same injected fetcher.
    let robots: RobotsPolicy;
    let robotsBody: string | null = null;
    const robotsUrl = `${origin}/robots.txt`;
    try {
      const r = await o.fetchPage(robotsUrl);
      if (new URL(r.url).origin === origin && r.status >= 200 && r.status < 300)
        robotsBody = r.body;
      robots =
        new URL(r.url).origin !== origin
          ? policyFromFetch({ kind: "status", status: 404 }, o.productToken) // redirected away: treat as unavailable
          : policyFromFetch(
              r.status >= 200 && r.status < 300
                ? { kind: "ok", body: r.body }
                : { kind: "status", status: r.status },
              o.productToken,
            );
    } catch (e) {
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
    const frontier = new Frontier({ origin, robots, maxPages: o.maxPages, maxDepth: o.maxDepth });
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
    // 2. Breadth-first crawl.
    for (let item = frontier.next(); item !== undefined; item = frontier.next()) {
      if (o.shouldStop?.() === true) return await finish("canceled");
      pages += 1;
      let res: PageResponse;
      try {
        res = await o.fetchPage(item.url);
      } catch (e) {
        const code = e instanceof FetchFailure ? e.code : "network_error";
        await emit([{ url: item.url, source: "html", code: `fetch_${safeCode(code)}` }]);
        continue;
      }
      if (new URL(res.url).origin !== origin) {
        await emit([
          {
            url: item.url,
            source: "html",
            code: "redirect_other_origin",
            detail: new URL(res.url).origin,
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
    return { status: "failed", pages, findings: total, failureCode: "runner_error" };
  }
}

/** Production fetcher: safeFetch with a fixed user agent and caps. Maps errors to short codes. */
export function safeFetchPage(options: {
  userAgent: string;
  maxBytes: number;
  timeoutMs: number;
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
      });
      return {
        status: r.status,
        contentType: r.headers["content-type"] ?? "",
        body: r.body.toString("utf8"),
        url: r.url,
      };
    } catch (e) {
      throw new FetchFailure(e instanceof SafeFetchError ? e.code : "network_error");
    }
  };
}
