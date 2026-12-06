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

export interface OverviewRow {
  name: string;
  state: string;
  n: string | number | bigint;
}

/** Turns (queue, state, count) rows into one line per known queue. Unknown queues are ignored. */
export function foldOverview(rows: readonly OverviewRow[]): QueueOverview[] {
  const byQueue = new Map<string, QueueOverview>();
  for (const q of QUEUES) {
    byQueue.set(q.name, { queue: q.name, queued: 0, running: 0, succeeded: 0, failed: 0, dead: 0 });
  }
  for (const row of rows) {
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

/** Read-only counts per queue and state. Counts only: no payloads, no job ids, no workspace ids. */
export async function getJobOverview(pool: pg.Pool): Promise<QueueOverview[]> {
  const rows = await pool.query<{ name: string; state: string; n: string }>(
    `select name, state::text as state, count(*)::text as n from ${QUEUE_SCHEMA}.job group by name, state`,
  );
  return foldOverview(rows.rows);
}

/**
 * The same counts for the web app, through the staff-only database function sv_job_overview (0024).
 * The web login never reads the queue tables itself. A user who is not staff gets error 42501.
 */
export async function getJobOverviewForStaff(
  pool: pg.Pool,
  userId: string,
): Promise<QueueOverview[]> {
  const rows = await pool.query<{ queue_name: string; state: string; n: string }>(
    "select queue_name, state, n::text as n from sv_job_overview($1)",
    [userId],
  );
  return foldOverview(rows.rows.map((r) => ({ name: r.queue_name, state: r.state, n: r.n })));
}
