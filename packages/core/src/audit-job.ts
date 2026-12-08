// Z2.5: job entry point for one audit run. OFF by default: nothing calls this and the switch is a
// constant that stays false until the owner decides (host, crawler name, go-live). The function is
// dependency-injected (claim, sink, fetcher), so it holds no database or network code itself.
import {
  runAudit,
  type AuditSink,
  type PageFetcher,
  type Politeness,
  type RunSummary,
} from "./audit-runner.ts";

/** The go-live switch. Changing it is an owner decision: see docs/STATE.md, Z2.4 owner items. */
export const AUDIT_CRAWL_ENABLED = false;

/** Engineering ceilings against runaway settings. They are not product limits and not plan limits. */
export const AUDIT_HARD_CEILINGS = { maxPages: 1000, maxDepth: 10 } as const;

export interface QueuedRun {
  runId: string;
  /** Bare host of the site as stored. */
  domain: string;
  /** Re-read at run time: the site may have been archived since the run was queued. */
  siteVerified: boolean;
}

/**
 * Credits hooks (injected, so this file stays free of database code). `reserve` runs before any
 * page is fetched and returns false when the balance is short: the run then ends as failed with
 * code insufficient_credits and nothing is crawled. `settle` runs after the crawl with the number
 * of pages that were analyzed (failed fetches, redirects and non-200 pages cost nothing) and must
 * release whatever was not used. Only a completed run is charged: a failed or canceled run settles
 * with 0 (owner rule: failed crawls are free).
 */
export interface CreditHooks {
  reserve: (runId: string, maxPages: number) => Promise<boolean>;
  settle: (runId: string, analyzedPages: number) => Promise<void>;
}

export interface AuditJobOptions {
  enabled: boolean;
  /** Next queued run for this job's workspace, or null. */
  claim: () => Promise<QueuedRun | null>;
  makeSink: (runId: string) => AuditSink;
  fetchPage: PageFetcher;
  /** Crawler token: an owner decision, always passed in. */
  productToken: string;
  maxPages: number;
  maxDepth: number;
  shouldStop?: () => boolean | Promise<boolean>;
  /** Pacing from config (WO-P1-01D). Absent: that limit is off in the runner. */
  minDelayMs?: number;
  maxRunMs?: number;
  /** Crawl-delay cap, 5xx retries, rate halving (WO-P1-01E). Absent: off. */
  politeness?: Politeness;
  /** Absent: no credits are charged (dev and tests only). */
  credits?: CreditHooks;
}

export type AuditJobResult =
  | { outcome: "disabled" }
  | { outcome: "bad_settings"; reason: string }
  | { outcome: "nothing_to_do" }
  | {
      outcome: "refused";
      runId: string;
      reason: "site_not_verified" | "bad_domain" | "insufficient_credits";
    }
  | { outcome: "ran"; runId: string; summary: RunSummary };

const TOKEN = /^[A-Za-z][A-Za-z0-9_-]{2,39}$/;
const HOST = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

export async function runAuditJob(o: AuditJobOptions): Promise<AuditJobResult> {
  if (!o.enabled) return { outcome: "disabled" };
  if (!TOKEN.test(o.productToken)) return { outcome: "bad_settings", reason: "product_token" };
  const okInt = (n: number, max: number): boolean => Number.isInteger(n) && n >= 1 && n <= max;
  if (!okInt(o.maxPages, AUDIT_HARD_CEILINGS.maxPages))
    return { outcome: "bad_settings", reason: "max_pages" };
  if (!okInt(o.maxDepth, AUDIT_HARD_CEILINGS.maxDepth))
    return { outcome: "bad_settings", reason: "max_depth" };
  const run = await o.claim();
  if (run === null) return { outcome: "nothing_to_do" };
  const refuse = async (
    reason: "site_not_verified" | "bad_domain" | "insufficient_credits",
  ): Promise<AuditJobResult> => {
    const sink = o.makeSink(run.runId);
    await sink.start();
    await sink.finish({ status: "failed", pagesFound: 0, failureCode: reason });
    return { outcome: "refused", runId: run.runId, reason };
  };
  if (!run.siteVerified) return refuse("site_not_verified");
  if (!HOST.test(run.domain)) return refuse("bad_domain");
  if (o.credits !== undefined && !(await o.credits.reserve(run.runId, o.maxPages)))
    return refuse("insufficient_credits");
  let summary: RunSummary;
  try {
    summary = await runAudit({
      // https only: a verified site is crawled over TLS, never plain http.
      origin: `https://${run.domain}`,
      fetchPage: o.fetchPage,
      sink: o.makeSink(run.runId),
      productToken: o.productToken,
      maxPages: o.maxPages,
      maxDepth: o.maxDepth,
      ...(o.shouldStop === undefined ? {} : { shouldStop: o.shouldStop }),
      ...(o.minDelayMs === undefined ? {} : { minDelayMs: o.minDelayMs }),
      ...(o.maxRunMs === undefined ? {} : { maxRunMs: o.maxRunMs }),
      ...(o.politeness ?? {}),
    });
  } catch (error) {
    // Nothing we can vouch for was analyzed: give every reserved credit back, then rethrow.
    if (o.credits !== undefined) await o.credits.settle(run.runId, 0);
    throw error;
  }
  if (o.credits !== undefined)
    await o.credits.settle(run.runId, summary.status === "completed" ? summary.analyzedPages : 0);
  return { outcome: "ran", runId: run.runId, summary };
}
