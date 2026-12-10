// Queue definitions. Retry and backoff numbers are config defaults, all TO VERIFY with the owner.
export const QUEUE_SCHEMA = "pgboss";

export interface QueueSpec {
  name: string;
  deadLetter: string;
  retryLimit: number;
  retryDelaySeconds: number;
  retryBackoff: boolean;
  retryDelayMaxSeconds: number;
  expireInSeconds: number;
  /** pg-boss queue policy. Absent: standard. */
  policy?: "exclusive";
}

function spec(name: string, overrides: Partial<QueueSpec> = {}): QueueSpec {
  return {
    name,
    deadLetter: `${name}.dead`,
    retryLimit: 3,
    retryDelaySeconds: 5,
    retryBackoff: true,
    retryDelayMaxSeconds: 300,
    expireInSeconds: 300,
    ...overrides,
  };
}

/** Test job used by the retry and dead-letter proof. It does nothing useful. */
export const TEST_QUEUE = spec("system.test");
/** Expiry job body: releases overdue credit reservations (ADR-005, every 5 minutes). */
export const EXPIRY_QUEUE = spec("credits.expire-stale", { retryLimit: 2 });

/**
 * One audit run per job. No automatic retry: a run that fails is closed as failed by the runner, and
 * a retry would add findings twice. Expiry is an engineering number, TO VERIFY with real run times.
 */
export const AUDIT_QUEUE = spec("search.audit-run", {
  retryLimit: 0,
  expireInSeconds: 1800,
  // Needed for the dedupe: with the standard policy a singletonKey does NOT stop a second job (found
  // by the P1-01B test). exclusive allows one queued or active job per singletonKey (the run id).
  policy: "exclusive",
});

/**
 * Dispatch job (P1-01B): finds queued audit runs that have no job and sends one. No retry: the next
 * scheduled run does the same work. The schedule itself comes from config, never from this file.
 */
export const DISPATCH_QUEUE = spec("search.audit-dispatch", {
  retryLimit: 0,
  expireInSeconds: 300,
});

/**
 * Reaper job (P1-01C): closes runs stuck in running as failed / timed_out. No retry: the next
 * scheduled pass does the same work. Schedule and margin come from config, never from this file.
 */
export const REAPER_QUEUE = spec("search.audit-reaper", {
  retryLimit: 0,
  expireInSeconds: 300,
});

/**
 * Retention marking job (G2, ADR-011 rule 1): marks finished audit runs past the retention age.
 * Marks only, deletes nothing. No retry: the next pass does the same work. Schedule and age come
 * from config, never from this file.
 */
export const RETENTION_QUEUE = spec("search.audit-retention-mark", {
  retryLimit: 0,
  expireInSeconds: 600,
});

/**
 * Weekly AI tracking job (ADR-016 slice B): one pass over the workspaces that have active prompts. No
 * retry: a workspace that fails is skipped and the next scheduled pass (or a rerun in the same week)
 * does the same work, because a stored result is never asked twice. Schedule comes from config.
 */
export const TRACKING_QUEUE = spec("ai.tracking-weekly", {
  retryLimit: 0,
  expireInSeconds: 3600,
});

/**
 * Weekly scheduled-audit pass (US-1.4): finds the sites whose workspace turned the weekly audit
 * on and creates one queued run per due site. No retry: the next pass (or a rerun in the same
 * week) does the same work, because the weekly idempotency key returns the existing run.
 */
export const SCHEDULE_AUDIT_QUEUE = spec("search.audit-schedule-weekly", {
  retryLimit: 0,
  expireInSeconds: 3600,
});

export const QUEUES: readonly QueueSpec[] = [
  TEST_QUEUE,
  EXPIRY_QUEUE,
  AUDIT_QUEUE,
  DISPATCH_QUEUE,
  REAPER_QUEUE,
  RETENTION_QUEUE,
  TRACKING_QUEUE,
  SCHEDULE_AUDIT_QUEUE,
];
export const EXPIRY_CRON = "*/5 * * * *";
