// Z3.0: builds the audit service that the job queue calls. Off unless `enabled` is true, and the
// shipped worker passes AUDIT_CRAWL_ENABLED (false). Each database call is its own short
// transaction with the workspace set and NO user, so the policies treat it as the job and a long
// crawl never holds a transaction open. Nothing here reads the network except through the
// injected page fetcher (production: safeFetchPage).
import type pg from "pg";
import { createCancelSignal, createDbAuditSink, loadQueuedRun, type Queryable } from "@seo-geo/db";
import { runAuditJob, type CreditHooks } from "@seo-geo/core/audit-job";
import type { PageFetcher, Politeness } from "@seo-geo/core/audit-runner";
import type { AuditService } from "@seo-geo/jobs";
import { Ledger, LedgerError } from "@seo-geo/credits";

export interface AuditWiring {
  enabled: boolean;
  /** Crawler token (owner decision). Required when enabled. */
  productToken: string;
  maxPages: number;
  maxDepth: number;
  fetchPage: PageFetcher;
  /**
   * How often a running audit reads its cancel flag. Owner config, no default: when absent the flag
   * is read before every page.
   */
  cancelCheckEveryMs?: number;
  /** Pacing from config (WO-P1-01D). */
  minDelayMs?: number;
  maxRunMs?: number;
  /** Crawl-delay cap, 5xx retries, rate halving (WO-P1-01E). */
  politeness?: Politeness;
}

/** A Queryable that runs every statement in its own transaction for one workspace (job role, no user). */
export function jobQueryable(pool: pg.Pool, workspaceId: string): Queryable {
  return {
    async query(sql, params) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        try {
          await client.query("select set_config('app.workspace_id', $1, true)", [workspaceId]);
          const r = await client.query(sql, params);
          await client.query("commit");
          return { rows: r.rows as Record<string, unknown>[], rowCount: r.rowCount };
        } catch (e) {
          await client.query("rollback");
          throw e;
        }
      } finally {
        client.release();
      }
    },
  };
}

/**
 * One credit per analyzed page (owner-approved model, Dec 8): reserve up to the page cap before the
 * crawl, charge the pages actually analyzed after it, release the rest. Both calls use one fixed
 * key per run, so a retried job never reserves or charges twice (a replayed reserve returns the
 * same reservation).
 */
export function creditHooks(ledger: Ledger, workspaceId: string): CreditHooks {
  const reserveKey = (runId: string): string => `audit-run:${runId}:reserve`;
  const held = new Map<string, { reservationId: string; amount: number }>();
  return {
    async reserve(runId, maxPages) {
      try {
        const r = await ledger.reserve(workspaceId, { amount: maxPages, key: reserveKey(runId) });
        held.set(runId, { reservationId: r.reservationId, amount: maxPages });
        return true;
      } catch (error) {
        if (error instanceof LedgerError && error.code === "insufficient_credits") return false;
        throw error;
      }
    },
    async settle(runId, analyzedPages) {
      const h = held.get(runId);
      if (h === undefined) return;
      held.delete(runId);
      // Never charge more than was reserved.
      const actual = Math.min(analyzedPages, h.amount);
      await ledger.commit(workspaceId, h.reservationId, actual, `audit-run:${runId}:commit`);
    },
  };
}

export function buildAuditService(pool: pg.Pool, w: AuditWiring): AuditService {
  const ledger = new Ledger({ pool });
  return {
    enabled: w.enabled,
    async run({ workspaceId, runId }) {
      const db = jobQueryable(pool, workspaceId);
      const result = await runAuditJob({
        enabled: w.enabled,
        // Only this job's own run, and only while it is still queued.
        claim: () => loadQueuedRun(db, workspaceId, runId),
        makeSink: () => createDbAuditSink(db, { workspaceId, runId }),
        fetchPage: w.fetchPage,
        productToken: w.productToken,
        maxPages: w.maxPages,
        maxDepth: w.maxDepth,
        ...(w.minDelayMs === undefined ? {} : { minDelayMs: w.minDelayMs }),
        ...(w.maxRunMs === undefined ? {} : { maxRunMs: w.maxRunMs }),
        ...(w.politeness === undefined ? {} : { politeness: w.politeness }),
        // Stops before the next page once the run is canceled; partial findings stay.
        credits: creditHooks(ledger, workspaceId),
        shouldStop: createCancelSignal(
          db,
          { workspaceId, runId },
          w.cancelCheckEveryMs === undefined ? {} : { checkEveryMs: w.cancelCheckEveryMs },
        ),
      });
      if (result.outcome === "bad_settings") throw new Error(`audit settings: ${result.reason}`);
    },
  };
}
