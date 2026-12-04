import pg from "pg";
import { getJobOverview, type QueueOverview } from "@seo-geo/jobs/overview";

export type JobOverviewResult = { kind: "ok"; rows: QueueOverview[] } | { kind: "unavailable" };

let pool: pg.Pool | undefined;

/**
 * Staff access is a screen fixture today (admin-shell.ts), not authorization. Until a real staff
 * check exists (T0.11/T0.12) the live queue counts are never read in production.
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
