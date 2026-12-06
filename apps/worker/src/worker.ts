import pg from "pg";
import { Ledger } from "@seo-geo/credits";
import { AUDIT_CRAWL_ENABLED } from "@seo-geo/core/audit-job";
import { safeFetchPage } from "@seo-geo/core/audit-runner";
import { createBoss, registerWorkers, type ConnectionConfig } from "@seo-geo/jobs";
import { buildAuditService, type AuditWiring } from "./audit-wiring.js";
import { bossErrorListener, defaultWorkerLogger } from "./boss-errors.js";
import type { Logger } from "@seo-geo/core";

export interface RunningWorker {
  stop(): Promise<void>;
}

/** Starts the job worker with the runtime database role. It never installs or migrates a schema. */
export async function startWorker(
  connection: ConnectionConfig,
  options: { audit?: AuditWiring; logger?: Logger } = {},
): Promise<RunningWorker> {
  const pool = new pg.Pool({ ...connection, max: 4 });
  const boss = createBoss(connection);
  boss.on("error", bossErrorListener(options.logger ?? defaultWorkerLogger()));
  try {
    await boss.start();
    // The shipped default is OFF: no token, no subscription. Tests inject their own wiring.
    const audit =
      options.audit ??
      ({
        enabled: AUDIT_CRAWL_ENABLED,
        productToken: "",
        maxPages: 1,
        maxDepth: 1,
        fetchPage: safeFetchPage({ userAgent: "unset", maxBytes: 1_000_000, timeoutMs: 10_000 }),
      } satisfies AuditWiring);
    await registerWorkers(boss, {
      ledger: new Ledger({ pool }),
      audit: buildAuditService(pool, audit),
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
