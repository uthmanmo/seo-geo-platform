import { getJobOverviewForStaff, type QueueOverview } from "@seo-geo/jobs/overview";
import { getPool } from "./db-pool";

export type JobOverviewResult = { kind: "ok"; rows: QueueOverview[] } | { kind: "unavailable" };

export type OverviewReader = (userId: string) => Promise<QueueOverview[]>;

/**
 * Queue counts for the staff job page. The page checks staff first (lib/staff.ts); the database
 * function checks again (sv_job_overview, migration 0024) and returns counts only, so the web login
 * never reads the queue tables. Any error, including "not staff", shows as unavailable and leaks
 * nothing. Works the same in production and development.
 */
export async function loadJobOverview(
  userId: string,
  read: OverviewReader = (id) => getJobOverviewForStaff(getPool(), id),
): Promise<JobOverviewResult> {
  try {
    return { kind: "ok", rows: await read(userId) };
  } catch {
    return { kind: "unavailable" };
  }
}
