import type { PgBoss } from "pg-boss";

// Serverless drain (deploy readiness). A hosting platform that cannot keep a worker process alive calls
// the app on a schedule; the app then fetches queued jobs in batches, runs them, and settles each batch.
// It never installs or migrates a schema, it logs nothing, and a failure never carries the error text
// into the job record (the text can hold a connection string or a customer value).

export type DrainBoss = Pick<PgBoss, "fetch" | "complete" | "fail" | "send">;

export interface DrainJob {
  id: string;
  data: unknown;
}

export type DrainHandler = (jobs: DrainJob[]) => Promise<void>;

export interface DrainOptions {
  /** Stop starting new batches after this many milliseconds. Keep it under the function limit. */
  budgetMs: number;
  /** Jobs fetched per batch. */
  batchSize: number;
  /** Clock, for tests. */
  now?: () => number;
}

export interface DrainResult {
  /** Jobs completed. */
  completed: number;
  /** Jobs failed (the handler threw). */
  failed: number;
  /** True when the budget ran out before every queue was empty. */
  outOfTime: boolean;
}

/**
 * Drains the named queues in order. Between batches it checks the budget; a batch already started is
 * finished and settled, so a job is never left active because the budget ended.
 */
export async function drainQueues(
  boss: DrainBoss,
  handlers: Readonly<Record<string, DrainHandler>>,
  options: DrainOptions,
): Promise<DrainResult> {
  if (!Number.isInteger(options.batchSize) || options.batchSize < 1)
    throw new Error("drain batch size must be a whole number, 1 or more");
  if (!Number.isFinite(options.budgetMs) || options.budgetMs < 1)
    throw new Error("drain budget must be 1 millisecond or more");
  const now = options.now ?? Date.now;
  const stopAt = now() + options.budgetMs;
  const result: DrainResult = { completed: 0, failed: 0, outOfTime: false };
  for (const [queue, handler] of Object.entries(handlers)) {
    for (;;) {
      if (now() >= stopAt) {
        result.outOfTime = true;
        return result;
      }
      const jobs = await boss.fetch<unknown>(queue, { batchSize: options.batchSize });
      if (jobs.length === 0) break;
      const ids = jobs.map((job) => job.id);
      try {
        await handler(jobs.map((job) => ({ id: job.id, data: job.data })));
        await boss.complete(queue, ids);
        result.completed += ids.length;
      } catch {
        await boss.fail(queue, ids, { reason: "handler failed" });
        result.failed += ids.length;
      }
      if (jobs.length < options.batchSize) break;
    }
  }
  return result;
}

/**
 * Puts one job on a queue at most once per window. The standard queue policy does not stop a second job
 * for the same key, so the throttle uses the time slot (singletonSeconds) as well as the key.
 */
export async function enqueueOncePerWindow(
  boss: Pick<PgBoss, "send">,
  queue: string,
  windowSeconds: number,
): Promise<boolean> {
  if (!Number.isInteger(windowSeconds) || windowSeconds < 1)
    throw new Error("window must be a whole number of seconds, 1 or more");
  const id = await boss.send(queue, {}, { singletonKey: "cron", singletonSeconds: windowSeconds });
  return id !== null;
}
