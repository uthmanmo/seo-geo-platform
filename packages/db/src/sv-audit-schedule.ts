// US-1.4: weekly scheduled audits (columns and due-sites function from 0038). The weekly pass
// (serverless cron drain) lists due sites as the job role, then creates one queued run per site
// inside a system-workspace transaction (workspace set, no user: the 0018 insert policy allows
// the job). A scheduled run carries requested_by null and a weekly idempotency key, so a repeat
// pass in the same ISO week returns the same run instead of piling up. One active run per site
// still holds: a site whose earlier run is still queued or running is skipped for the week.
// Nothing here sends a job or starts a crawl; the crawl flag is untouched.
import type { Queryable } from "./sv-usage.js";
import { ActiveRunExistsError, SiteNotVerifiedError } from "./sv-audit-run.ts";

export interface DueSite {
  workspaceId: string;
  siteId: string;
}

/** Ids of the sites the weekly pass should create a run for (function from 0038). */
export async function listDueWeeklyAuditSites(db: Queryable, limit: number): Promise<DueSite[]> {
  const r = await db.query("select workspace_id, site_id from sv_audit_weekly_due_sites($1)", [
    Math.floor(limit),
  ]);
  return r.rows.map((row) => ({
    workspaceId: String(row.workspace_id),
    siteId: String(row.site_id),
  }));
}

/** Turns the weekly audit on or off for one site, inside the caller's tenant transaction. */
export async function setWeeklyAuditEnabled(
  db: Queryable,
  input: { workspaceId: string; siteId: string; enabled: boolean },
): Promise<boolean> {
  // No updated_at here: the column-level update grant (0011 + 0038) does not cover it.
  const r = await db.query(
    `update sv_sites set weekly_audit_enabled = $3
      where workspace_id = $1 and id = $2`,
    [input.workspaceId, input.siteId, input.enabled],
  );
  return r.rowCount === 1;
}

/** The idempotency key for a scheduled run: one per site per ISO week (yyyy-Www). */
export function weeklyAuditKey(siteId: string, at: Date): string {
  const day = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()));
  // ISO week: Thursday of the current week decides the week-year.
  day.setUTCDate(day.getUTCDate() + 4 - (((day.getUTCDay() + 6) % 7) + 1) + 1);
  const yearStart = new Date(Date.UTC(day.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((day.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  const ww = String(week).padStart(2, "0");
  return `weekly-${siteId}-${String(day.getUTCFullYear())}W${ww}`;
}

export interface ScheduledRun {
  runId: string;
  status: string;
  /** False when this week's run already existed (replay). */
  created: boolean;
}

async function findScheduled(db: Queryable, workspaceId: string, siteId: string, key: string) {
  const r = await db.query(
    `select id, status from sv_audit_runs
      where workspace_id = $1 and site_id = $2 and idempotency_key = $3`,
    [workspaceId, siteId, key],
  );
  const row = r.rows[0];
  return row === undefined
    ? null
    : ({ runId: String(row.id), status: String(row.status), created: false } as ScheduledRun);
}

/**
 * Creates this week's run for a due site, inside a system-workspace transaction. Marks the site
 * in the same transaction, so a crash between create and mark cannot create the run twice (the
 * weekly key would still dedupe the next pass). A site that already has an active run is left
 * unmarked: the next pass tries again, so a busy week does not silently skip the site.
 */
export async function createScheduledAuditRun(
  db: Queryable,
  input: { workspaceId: string; siteId: string; at: Date },
): Promise<ScheduledRun> {
  const key = weeklyAuditKey(input.siteId, input.at);
  const existing = await findScheduled(db, input.workspaceId, input.siteId, key);
  if (existing !== null) return existing;
  await db.query("savepoint sv_create_scheduled_run");
  let inserted;
  try {
    inserted = await db.query(
      `insert into sv_audit_runs (workspace_id, site_id, requested_by, idempotency_key)
       values ($1, $2, null, $3)
       on conflict (workspace_id, site_id, idempotency_key) where idempotency_key is not null do nothing
       returning id, status`,
      [input.workspaceId, input.siteId, key],
    );
  } catch (error) {
    const e = error as { code?: string; constraint?: string };
    if (e.code === "23505" && e.constraint === "sv_audit_runs_one_active_idx") {
      await db.query("rollback to savepoint sv_create_scheduled_run");
      const replay = await findScheduled(db, input.workspaceId, input.siteId, key);
      if (replay !== null) return replay;
      throw new ActiveRunExistsError();
    }
    if (e.code === "23514" && error instanceof Error && error.message.includes("verified site"))
      throw new SiteNotVerifiedError();
    throw error;
  }
  await db.query("release savepoint sv_create_scheduled_run");
  const row = inserted.rows[0];
  if (row === undefined) {
    const replay = await findScheduled(db, input.workspaceId, input.siteId, key);
    if (replay !== null) return replay;
    throw new ActiveRunExistsError();
  }
  const runId = String(row.id);
  await db.query(
    `insert into audit_log (workspace_id, actor_user_id, action, target_type, target_id, meta)
     values ($1, null, 'audit.run_scheduled', 'audit_run', $2, $3)`,
    [input.workspaceId, runId, JSON.stringify({ site_id: input.siteId, weekly: true })],
  );
  await db.query(
    `update sv_sites set weekly_audit_last_at = $3 where workspace_id = $1 and id = $2`,
    [input.workspaceId, input.siteId, input.at],
  );
  return { runId, status: String(row.status), created: true };
}
