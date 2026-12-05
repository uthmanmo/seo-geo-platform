import type { PgBoss } from "pg-boss";
import { AUDIT_QUEUE, EXPIRY_CRON, EXPIRY_QUEUE, TEST_QUEUE } from "./queues.js";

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

export interface TestJobData {
  /** When true the handler throws, to prove retry and dead-letter. */
  fail?: boolean;
}

export const EXPIRY_BATCH = 500;

/** Subscribes the handlers and the expiry schedule. Handlers log nothing and keep no job state. */
export async function registerWorkers(
  boss: PgBoss,
  deps: { ledger: ExpiryService; audit?: AuditService },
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
  await boss.schedule(EXPIRY_QUEUE.name, EXPIRY_CRON);
}
