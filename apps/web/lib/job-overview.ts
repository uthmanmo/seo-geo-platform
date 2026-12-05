import pg from "pg";
import { getJobOverview, type QueueOverview } from "@seo-geo/jobs/overview";

export type JobOverviewResult = { kind: "ok"; rows: QueueOverview[] } | { kind: "unavailable" };

let pool: pg.Pool | undefined;

/**
 * The page that calls this is staff-only (lib/staff.ts, migration 0019). Reading live queue counts in
 * production is still switched off here: it needs its own check that the runtime login may read the
 * queue schema, so it is a separate task.
 */
export async function loadJobOverview(
  env: { NODE_ENV?: string | undefined; DATABASE_URL?: string | undefined } = process.env,
): Promise<JobOverviewResult> {
  if (env.NODE_ENV === "production" || env.DATABASE_URL === undefined || env.DATABASE_URL === "") {
    return { kind: "unavailable" };
  }
  try {
    pool ??= new pg.Pool({ connectionString: env.DATABASE_URL, max: 2 });
    return { kind: "ok", rows: await getJobOverview(pool) };
  } catch {
    return { kind: "unavailable" };
  }
}
