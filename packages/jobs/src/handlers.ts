import type { PgBoss } from "pg-boss";
import { EXPIRY_CRON, EXPIRY_QUEUE, TEST_QUEUE } from "./queues.js";

export interface ExpiryService {
  expireStale(limit: number): Promise<{ expired: number; skipped: number }>;
}

export interface TestJobData {
  /** When true the handler throws, to prove retry and dead-letter. */
  fail?: boolean;
}

export const EXPIRY_BATCH = 500;

/** Subscribes the handlers and the expiry schedule. Handlers log nothing and keep no job state. */
export async function registerWorkers(
  boss: PgBoss,
  deps: { ledger: ExpiryService },
): Promise<void> {
  await boss.work<TestJobData>(TEST_QUEUE.name, (jobs) => {
    const failing = jobs.some((job) => job.data.fail === true);
    return failing ? Promise.reject(new Error("test job failed on purpose")) : Promise.resolve();
  });
  await boss.work(EXPIRY_QUEUE.name, () =>
    deps.ledger.expireStale(EXPIRY_BATCH).then(() => undefined),
  );
  await boss.schedule(EXPIRY_QUEUE.name, EXPIRY_CRON);
}
