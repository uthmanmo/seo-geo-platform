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
}

export type AuditJobResult =
  | { outcome: "disabled" }
  | { outcome: "bad_settings"; reason: string }
  | { outcome: "nothing_to_do" }
  | { outcome: "refused"; runId: string; reason: "site_not_verified" | "bad_domain" }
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
  const refuse = async (reason: "site_not_verified" | "bad_domain"): Promise<AuditJobResult> => {
    const sink = o.makeSink(run.runId);
    await sink.start();
    await sink.finish({ status: "failed", pagesFound: 0, failureCode: reason });
    return { outcome: "refused", runId: run.runId, reason };
  };
  if (!run.siteVerified) return refuse("site_not_verified");
  if (!HOST.test(run.domain)) return refuse("bad_domain");
  const summary = await runAudit({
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
  return { outcome: "ran", runId: run.runId, summary };
}
