// Deploy readiness: the scheduled drain for a host that cannot keep a worker process alive (Vercel).
// The host calls GET /api/cron/jobs on a schedule with `Authorization: Bearer <CRON_SECRET>`. The route
// queues the weekly jobs (once per window), then drains the queues in batches inside the time budget.
// Dormant by design: with AI_TRACKING_LIMIT unset the weekly tracking pass is not queued, and the
// shipped engine list is empty, so a pass that does run calls no engine. Audit crawling stays off.
import { timingSafeEqual } from "node:crypto";
import type pg from "pg";
import { listTrackingWorkspaces, type Queryable } from "@seo-geo/db/ai-tracking";
import { createScheduledAuditRun, listDueWeeklyAuditSites } from "@seo-geo/db/sites";
import { withSystemWorkspace } from "@seo-geo/tenancy";
import { AiQuota, AiTracking, Ledger, type TrackingEngine } from "@seo-geo/credits";
import { resolvePlanEngines } from "@seo-geo/providers";
import {
  drainQueues,
  enqueueOncePerWindow,
  EXPIRY_QUEUE,
  SCHEDULE_AUDIT_QUEUE,
  TRACKING_QUEUE,
  type DrainBoss,
  type DrainHandler,
  type DrainResult,
} from "@seo-geo/jobs/web";

type Env = Record<string, string | undefined>;

export const MIN_CRON_SECRET_LENGTH = 24;
/** Function limit on the host is 300 seconds. Stop starting batches well before it. */
export const DRAIN_BUDGET_MS = 240_000;
export const DRAIN_BATCH_SIZE = 10;
/** Same batch as the worker's expiry job (packages/jobs EXPIRY_BATCH). */
const EXPIRY_BATCH = 500;
const WEEK_SECONDS = 6 * 24 * 60 * 60;
const HOUR_SECONDS = 60 * 60;
/** Weekly scheduled-audit pass: at most this many sites per drain (US-1.4). */
const SCHEDULE_AUDIT_BATCH = 200;

export type CronAuth = "ok" | "unauthorized" | "not-configured";

/** Checks the bearer token. An unset or short secret means the route is closed, never open. */
export function authorizeCron(header: string | null, env: Env = process.env): CronAuth {
  const secret = env.CRON_SECRET;
  if (secret === undefined || secret.length < MIN_CRON_SECRET_LENGTH) return "not-configured";
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header ?? "");
  if (given.length !== expected.length) return "unauthorized";
  return timingSafeEqual(given, expected) ? "ok" : "unauthorized";
}

/** AI_TRACKING_LIMIT: a whole number, 1 or more. Unset or invalid means the tracking pass is off. */
export function readTrackingLimit(env: Env = process.env): number | null {
  const raw = env.AI_TRACKING_LIMIT?.trim();
  if (raw === undefined || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n >= 1 ? n : null;
}

function queryable(pool: pg.Pool): Queryable {
  return {
    async query(sql, params) {
      const r = await pool.query(sql, params);
      return { rows: r.rows as Record<string, unknown>[], rowCount: r.rowCount };
    },
  };
}

export function buildCronHandlers(
  pool: pg.Pool,
  trackingLimit: number | null,
): Record<string, DrainHandler> {
  const handlers: Record<string, DrainHandler> = {
    [EXPIRY_QUEUE.name]: () => new Ledger({ pool }).expireStale(EXPIRY_BATCH).then(() => undefined),
    // US-1.4: one queued run per due site, each in its own system-workspace transaction. A
    // failing site (for example an active run already exists) is skipped, the others go on.
    [SCHEDULE_AUDIT_QUEUE.name]: async () => {
      const due = await listDueWeeklyAuditSites(queryable(pool), SCHEDULE_AUDIT_BATCH);
      for (const site of due) {
        try {
          await withSystemWorkspace(pool, site.workspaceId, (client) =>
            createScheduledAuditRun(client, { ...site, at: new Date() }),
          );
        } catch {
          continue;
        }
      }
    },
  };
  if (trackingLimit !== null) {
    const tracking = new AiTracking({ pool, quota: new AiQuota({ pool }) });
    const db = queryable(pool);
    handlers[TRACKING_QUEUE.name] = async () => {
      // Same pass as the worker's runTrackingPass: a failing workspace is skipped, the others go on.
      for (const w of await listTrackingWorkspaces(db, trackingLimit)) {
        try {
          // The engine list comes from the plan config. No factory is passed (the live switch is off and
          // no key is wired), so every plan resolves to an empty list and nothing is called.
          const { engines } = resolvePlanEngines<TrackingEngine>(w.plan, {});
          if (engines.length === 0) continue;
          await tracking.runWeek(w.workspaceId, { plan: w.plan, engines, at: new Date() });
        } catch {
          continue;
        }
      }
    };
  }
  return handlers;
}

export interface CronRunResult extends DrainResult {
  queued: string[];
}

export async function runCron(
  boss: DrainBoss,
  pool: pg.Pool,
  env: Env = process.env,
): Promise<CronRunResult> {
  const trackingLimit = readTrackingLimit(env);
  const queued: string[] = [];
  if (await enqueueOncePerWindow(boss, EXPIRY_QUEUE.name, HOUR_SECONDS)) queued.push("expiry");
  if (await enqueueOncePerWindow(boss, SCHEDULE_AUDIT_QUEUE.name, WEEK_SECONDS))
    queued.push("scheduled-audits");
  if (
    trackingLimit !== null &&
    (await enqueueOncePerWindow(boss, TRACKING_QUEUE.name, WEEK_SECONDS))
  )
    queued.push("tracking");
  const drained = await drainQueues(boss, buildCronHandlers(pool, trackingLimit), {
    budgetMs: DRAIN_BUDGET_MS,
    batchSize: DRAIN_BATCH_SIZE,
  });
  return { ...drained, queued };
}
