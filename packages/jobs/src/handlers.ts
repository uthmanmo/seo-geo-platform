import type { PgBoss } from "pg-boss";
import {
  AUDIT_QUEUE,
  DISPATCH_QUEUE,
  EXPIRY_CRON,
  EXPIRY_QUEUE,
  REAPER_QUEUE,
  RETENTION_QUEUE,
  TEST_QUEUE,
  TRACKING_QUEUE,
} from "./queues.js";

export interface ExpiryService {
  expireStale(limit: number): Promise<{ expired: number; skipped: number }>;
}

export interface AuditJobData {
  workspaceId: string;
  runId: string;
}

/** Injected audit runner. The worker app builds it; this package knows nothing about crawling. */
export interface AuditService {
  /** Off means no worker is subscribed: queued audit jobs just wait. */
  enabled: boolean;
  run(data: AuditJobData): Promise<void>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseAuditJobData(data: unknown): AuditJobData | null {
  if (typeof data !== "object" || data === null) return null;
  const { workspaceId, runId } = data as Record<string, unknown>;
  return typeof workspaceId === "string" &&
    typeof runId === "string" &&
    UUID.test(workspaceId) &&
    UUID.test(runId)
    ? { workspaceId, runId }
    : null;
}

/**
 * Puts one audit run on the queue. singletonKey = run id, so sending the same run twice never makes
 * two jobs while the first one still exists. Returns the job id, or null when it was a duplicate.
 */
export async function enqueueAuditRun(
  boss: Pick<PgBoss, "send">,
  data: AuditJobData,
): Promise<string | null> {
  return boss.send(
    AUDIT_QUEUE.name,
    { workspaceId: data.workspaceId, runId: data.runId },
    {
      singletonKey: data.runId,
    },
  );
}

export interface DispatchConfig {
  /** Cron expression for the dispatch job. Owner decision: there is no default. */
  cron: string;
  /** Only runs queued at least this long are picked up (gives the normal path time first). */
  minAgeSeconds: number;
  /** Runs handled per pass. */
  limit: number;
  /** Lists queued runs across workspaces (ids only). */
  list(minAgeSeconds: number, limit: number): Promise<AuditJobData[]>;
}

export interface DispatchResult {
  sent: number;
  duplicates: number;
  failed: number;
}

/** One dispatch pass. A failed send is counted and skipped, so one bad run cannot block the rest. */
export async function dispatchQueuedRuns(
  boss: Pick<PgBoss, "send">,
  config: Pick<DispatchConfig, "minAgeSeconds" | "limit" | "list">,
): Promise<DispatchResult> {
  const result: DispatchResult = { sent: 0, duplicates: 0, failed: 0 };
  const candidates = await config.list(config.minAgeSeconds, config.limit);
  for (const candidate of candidates) {
    const data = parseAuditJobData(candidate);
    if (data === null) {
      result.failed += 1;
      continue;
    }
    try {
      const id = await enqueueAuditRun(boss, data);
      if (id === null) result.duplicates += 1;
      else result.sent += 1;
    } catch {
      result.failed += 1;
    }
  }
  return result;
}

export interface ReaperConfig {
  /** Cron expression for the reaper job. Owner decision: there is no default. */
  cron: string;
  /**
   * Safety margin added to the audit job's expireInSeconds (owner decision, no default). A run is
   * only reaped when it started longer ago than expireInSeconds + this margin.
   */
  marginSeconds: number;
  /** Runs closed per pass. */
  limit: number;
  /** Closes running runs older than the given age; returns how many it closed. */
  reap(olderThanSeconds: number, limit: number): Promise<number>;
}

/** Age after which a running run counts as stuck: the job expiry plus the configured margin. */
export function reaperAgeSeconds(marginSeconds: number): number {
  return AUDIT_QUEUE.expireInSeconds + marginSeconds;
}

/** One reaper pass. A bad margin is refused, so a typo can never reap runs that are still working. */
export async function reapStuckRuns(
  config: Pick<ReaperConfig, "marginSeconds" | "limit" | "reap">,
): Promise<number> {
  if (!Number.isFinite(config.marginSeconds) || config.marginSeconds < 0)
    throw new Error("reaper margin must be 0 or more");
  return config.reap(reaperAgeSeconds(config.marginSeconds), config.limit);
}

export interface RetentionConfig {
  /** Cron expression for the retention job. Owner decision: there is no default. */
  cron: string;
  /** Age in whole days after which a finished run is marked. ADR-011 says 90; it is config, not a constant. */
  ageDays: number;
  /** Runs marked per pass. */
  limit: number;
  /** Marks finished runs older than the age; returns how many it marked. Deletes nothing. */
  mark(ageDays: number, limit: number): Promise<number>;
}

/** One retention pass. A bad age (zero, negative, fractional, NaN) is refused, so a typo cannot mark young runs. */
export async function markRetentionEligibleRuns(
  config: Pick<RetentionConfig, "ageDays" | "limit" | "mark">,
): Promise<number> {
  if (!Number.isInteger(config.ageDays) || config.ageDays < 1)
    throw new Error("retention age must be a whole number of days, 1 or more");
  if (!Number.isInteger(config.limit) || config.limit < 1)
    throw new Error("retention limit must be a whole number, 1 or more");
  return config.mark(config.ageDays, config.limit);
}

export interface TrackingConfig {
  /** Cron expression for the weekly tracking job. Owner decision: there is no default. */
  cron: string;
  /** Workspaces handled per pass. */
  limit: number;
  /** Workspaces with active prompts that are not on basic. */
  list(limit: number): Promise<{ workspaceId: string; plan: string }[]>;
  /** Runs one workspace's week. Throws on failure; the pass counts it and goes on. */
  run(workspaceId: string, plan: string): Promise<void>;
}

export interface TrackingPassResult {
  ran: number;
  failed: number;
}

/** One tracking pass. A failing workspace is counted and skipped, so it cannot block the others. */
export async function runTrackingPass(
  config: Pick<TrackingConfig, "limit" | "list" | "run">,
): Promise<TrackingPassResult> {
  if (!Number.isInteger(config.limit) || config.limit < 1)
    throw new Error("tracking limit must be a whole number, 1 or more");
  const out: TrackingPassResult = { ran: 0, failed: 0 };
  for (const w of await config.list(config.limit)) {
    try {
      await config.run(w.workspaceId, w.plan);
      out.ran += 1;
    } catch {
      out.failed += 1;
    }
  }
  return out;
}

export interface TestJobData {
  /** When true the handler throws, to prove retry and dead-letter. */
  fail?: boolean;
}

export const EXPIRY_BATCH = 500;

/** Subscribes the handlers and the expiry schedule. Handlers log nothing and keep no job state. */
export async function registerWorkers(
  boss: PgBoss,
  deps: {
    ledger: ExpiryService;
    audit?: AuditService;
    dispatch?: DispatchConfig;
    reaper?: ReaperConfig;
    retention?: RetentionConfig;
    tracking?: TrackingConfig;
  },
): Promise<void> {
  await boss.work<TestJobData>(TEST_QUEUE.name, (jobs) => {
    const failing = jobs.some((job) => job.data.fail === true);
    return failing ? Promise.reject(new Error("test job failed on purpose")) : Promise.resolve();
  });
  await boss.work(EXPIRY_QUEUE.name, () =>
    deps.ledger.expireStale(EXPIRY_BATCH).then(() => undefined),
  );
  const audit = deps.audit;
  if (audit?.enabled === true) {
    await boss.work<unknown>(AUDIT_QUEUE.name, async (jobs) => {
      for (const job of jobs) {
        // A malformed payload is dropped as a failure, never passed on.
        const data = parseAuditJobData(job.data);
        if (data === null) throw new Error("bad audit job data");
        await audit.run(data);
      }
    });
  }
  const dispatch = deps.dispatch;
  if (dispatch !== undefined) {
    await boss.work(DISPATCH_QUEUE.name, () =>
      dispatchQueuedRuns(boss, dispatch).then(() => undefined),
    );
    await boss.schedule(DISPATCH_QUEUE.name, dispatch.cron);
  }
  const reaper = deps.reaper;
  if (reaper !== undefined) {
    await boss.work(REAPER_QUEUE.name, () => reapStuckRuns(reaper).then(() => undefined));
    await boss.schedule(REAPER_QUEUE.name, reaper.cron);
  }
  const retention = deps.retention;
  if (retention !== undefined) {
    await boss.work(RETENTION_QUEUE.name, () =>
      markRetentionEligibleRuns(retention).then(() => undefined),
    );
    await boss.schedule(RETENTION_QUEUE.name, retention.cron);
  }
  const tracking = deps.tracking;
  if (tracking !== undefined) {
    await boss.work(TRACKING_QUEUE.name, () => runTrackingPass(tracking).then(() => undefined));
    await boss.schedule(TRACKING_QUEUE.name, tracking.cron);
  }
  await boss.schedule(EXPIRY_QUEUE.name, EXPIRY_CRON);
}
