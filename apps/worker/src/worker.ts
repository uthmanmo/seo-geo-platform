import pg from "pg";
import { Ledger } from "@seo-geo/credits";
import { AUDIT_CRAWL_ENABLED } from "@seo-geo/core/audit-job";
import { safeFetchPage } from "@seo-geo/core/audit-runner";
import { readCrawlerConfig } from "@seo-geo/core/crawler-config";
import { createBoss, registerWorkers, type ConnectionConfig } from "@seo-geo/jobs";
import { buildAuditService, type AuditWiring } from "./audit-wiring.js";
import { buildJobsConfigs, readJobsSettings } from "./jobs-config.js";
import { bossErrorListener, defaultWorkerLogger } from "./boss-errors.js";
import type { Logger } from "@seo-geo/core";

export interface RunningWorker {
  stop(): Promise<void>;
}

/** Starts the job worker with the runtime database role. It never installs or migrates a schema. */
export async function startWorker(
  connection: ConnectionConfig,
  options: {
    audit?: AuditWiring;
    logger?: Logger;
    /** Settings source. Default: process.env. */
    env?: Record<string, string | undefined>;
    /** Test hook for the readiness guard. Default: the shipped constant (false). */
    crawlEnabled?: boolean;
  } = {},
): Promise<RunningWorker> {
  // Readiness guard (WO-P1-01D): with crawling on and settings missing or malformed, the worker
  // refuses to start before it touches the database. The error names variables only.
  const wiring =
    options.audit ??
    defaultAuditWiring(options.env ?? process.env, options.crawlEnabled ?? AUDIT_CRAWL_ENABLED);
  // Dispatch and reaper: dormant unless all of a job's variables are set; invalid settings stop the
  // worker before it touches the database. Retention (archive/mark only) follows the same rule.
  const jobsSettings = readJobsSettings(options.env ?? process.env);
  const pool = new pg.Pool({ ...connection, max: 4 });
  const boss = createBoss(connection);
  boss.on("error", bossErrorListener(options.logger ?? defaultWorkerLogger()));
  try {
    await boss.start();
    await registerWorkers(boss, {
      ledger: new Ledger({ pool }),
      audit: buildAuditService(pool, wiring),
      ...buildJobsConfigs(pool, jobsSettings),
    });
  } catch (error) {
    await boss.stop({ graceful: false, close: true }).catch(() => undefined);
    await pool.end();
    throw error;
  }
  return {
    async stop() {
      await boss.stop({ graceful: true, close: true });
      await pool.end();
    },
  };
}

/**
 * The shipped wiring. Crawling off: no identity, no number, and a fetcher that refuses to run.
 * Crawling on: everything comes from the validated settings, nothing from code.
 */
export function defaultAuditWiring(
  env: Record<string, string | undefined>,
  enabled: boolean,
): AuditWiring {
  const config = readCrawlerConfig(env, enabled);
  if (config === null) {
    return {
      enabled: false,
      productToken: "",
      maxPages: 1,
      maxDepth: 1,
      fetchPage: () => Promise.reject(new Error("crawling is off")),
    };
  }
  return {
    enabled: true,
    productToken: config.productToken,
    maxPages: config.maxPages,
    maxDepth: config.maxDepth,
    minDelayMs: config.minDelayMs,
    maxRunMs: config.maxRunMs,
    politeness: config.politeness,
    fetchPage: safeFetchPage({
      userAgent: config.userAgent,
      maxBytes: config.maxBytes,
      timeoutMs: config.fetchTimeoutMs,
    }),
  };
}
