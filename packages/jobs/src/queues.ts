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
export const AUDIT_QUEUE = spec("search.audit-run", { retryLimit: 0, expireInSeconds: 1800 });

export const QUEUES: readonly QueueSpec[] = [TEST_QUEUE, EXPIRY_QUEUE, AUDIT_QUEUE];
export const EXPIRY_CRON = "*/5 * * * *";
