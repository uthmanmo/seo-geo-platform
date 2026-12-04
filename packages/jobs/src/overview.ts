import type pg from "pg";
import { QUEUE_SCHEMA, QUEUES } from "./queues.ts";

export interface QueueOverview {
  queue: string;
  queued: number;
  running: number;
  succeeded: number;
  failed: number;
  /** Jobs that ran out of retries and now sit in the queue's dead-letter queue. */
  dead: number;
}

const STATE_COLUMN: Record<string, keyof Omit<QueueOverview, "queue" | "dead">> = {
  created: "queued",
  retry: "queued",
  active: "running",
  completed: "succeeded",
  failed: "failed",
};

/** Read-only counts per queue and state. Counts only: no payloads, no job ids, no workspace ids. */
export async function getJobOverview(pool: pg.Pool): Promise<QueueOverview[]> {
  const rows = await pool.query<{ name: string; state: string; n: string }>(
    `select name, state::text as state, count(*)::text as n from ${QUEUE_SCHEMA}.job group by name, state`,
  );
  const byQueue = new Map<string, QueueOverview>();
  for (const q of QUEUES) {
    byQueue.set(q.name, { queue: q.name, queued: 0, running: 0, succeeded: 0, failed: 0, dead: 0 });
  }
  for (const row of rows.rows) {
    const count = Number(row.n);
    const dead = QUEUES.find((q) => q.deadLetter === row.name);
    if (dead !== undefined) {
      const o = byQueue.get(dead.name);
      if (o !== undefined) o.dead += count;
      continue;
    }
    const o = byQueue.get(row.name);
    const column = STATE_COLUMN[row.state];
    if (o !== undefined && column !== undefined) o[column] += count;
  }
  return [...byQueue.values()];
}
