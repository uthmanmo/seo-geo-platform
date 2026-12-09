// P1-W1/W2: dispatch, reaper and retention settings from the environment. Every value is owner config with NO
// default in code: with none of a job's variables set, that job stays dormant (not scheduled).
// With some but not all set, or any invalid, the worker refuses to start. Errors name variables
// only, never values.
import type pg from "pg";
import {
  listQueuedRunsForDispatch,
  listTrackingWorkspaces,
  markRetentionEligible,
  reapStaleRuns,
  type Queryable,
} from "@seo-geo/db";
import { AiQuota, AiTracking, type TrackingEngine } from "@seo-geo/credits";
import type { DispatchConfig, ReaperConfig, RetentionConfig, TrackingConfig } from "@seo-geo/jobs";

export interface JobsSettings {
  dispatch?: { cron: string; minAgeSeconds: number; limit: number };
  reaper?: { cron: string; marginSeconds: number; limit: number };
  retention?: { cron: string; ageDays: number; limit: number };
  tracking?: { cron: string; limit: number };
}

type Env = Record<string, string | undefined>;

const CRON_FIELDS = /^\S+(\s+\S+){4}$/;

function read(env: Env, name: string): string | undefined {
  const v = env[name];
  return v === undefined || v.trim() === "" ? undefined : v.trim();
}

function wholeNumber(raw: string, min: number): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n >= min ? n : null;
}

/** Reads one job's three variables. Returns null when none are set. */
function group(
  env: Env,
  names: { cron: string; num: string; limit: string },
  numMin: number,
): { cron: string; num: number; limit: number } | null {
  const raw = {
    cron: read(env, names.cron),
    num: read(env, names.num),
    limit: read(env, names.limit),
  };
  const all = [names.cron, names.num, names.limit] as const;
  const present = [raw.cron, raw.num, raw.limit].filter((v) => v !== undefined).length;
  if (present === 0) return null;
  if (present < 3) {
    const missing = all.filter((n) => read(env, n) === undefined);
    throw new Error(`jobs settings incomplete, set all or none. Missing: ${missing.join(", ")}`);
  }
  const bad: string[] = [];
  const cron = raw.cron ?? "";
  if (!CRON_FIELDS.test(cron)) bad.push(`${names.cron} (needs 5 cron fields)`);
  const num = wholeNumber(raw.num ?? "", numMin);
  if (num === null) bad.push(`${names.num} (whole number, ${String(numMin)} or more)`);
  const limit = wholeNumber(raw.limit ?? "", 1);
  if (limit === null) bad.push(`${names.limit} (whole number, 1 or more)`);
  if (bad.length > 0 || num === null || limit === null) {
    throw new Error(`jobs settings invalid: ${bad.join(", ")}`);
  }
  return { cron, num, limit };
}

export function readJobsSettings(env: Env): JobsSettings {
  const out: JobsSettings = {};
  const d = group(
    env,
    {
      cron: "AUDIT_DISPATCH_CRON",
      num: "AUDIT_DISPATCH_MIN_AGE_SECONDS",
      limit: "AUDIT_DISPATCH_LIMIT",
    },
    0,
  );
  if (d !== null) out.dispatch = { cron: d.cron, minAgeSeconds: d.num, limit: d.limit };
  const r = group(
    env,
    {
      cron: "AUDIT_REAPER_CRON",
      num: "AUDIT_REAPER_MARGIN_SECONDS",
      limit: "AUDIT_REAPER_LIMIT",
    },
    0,
  );
  if (r !== null) out.reaper = { cron: r.cron, marginSeconds: r.num, limit: r.limit };
  const t = group(
    env,
    {
      cron: "AUDIT_RETENTION_CRON",
      num: "AUDIT_RETENTION_AGE_DAYS",
      limit: "AUDIT_RETENTION_LIMIT",
    },
    1,
  );
  if (t !== null) out.retention = { cron: t.cron, ageDays: t.num, limit: t.limit };
  // Weekly AI tracking: two variables, both or none. No default: with none set the job stays dormant.
  const trackCron = read(env, "AI_TRACKING_CRON");
  const trackLimit = read(env, "AI_TRACKING_LIMIT");
  if (trackCron !== undefined || trackLimit !== undefined) {
    const bad: string[] = [];
    if (trackCron === undefined || trackLimit === undefined) {
      const missing = [
        trackCron === undefined ? "AI_TRACKING_CRON" : null,
        trackLimit === undefined ? "AI_TRACKING_LIMIT" : null,
      ].filter((v) => v !== null);
      throw new Error(`jobs settings incomplete, set all or none. Missing: ${missing.join(", ")}`);
    }
    const limit = wholeNumber(trackLimit, 1);
    if (!CRON_FIELDS.test(trackCron)) bad.push("AI_TRACKING_CRON (needs 5 cron fields)");
    if (limit === null) bad.push("AI_TRACKING_LIMIT (whole number, 1 or more)");
    if (bad.length > 0 || limit === null)
      throw new Error(`jobs settings invalid: ${bad.join(", ")}`);
    out.tracking = { cron: trackCron, limit };
  }
  return out;
}

/** One statement per call, job role, no workspace and no user (the functions are job-only definers). */
function poolQueryable(pool: pg.Pool): Queryable {
  return {
    async query(sql, params) {
      const r = await pool.query(sql, params);
      return { rows: r.rows as Record<string, unknown>[], rowCount: r.rowCount };
    },
  };
}

/**
 * The engines the weekly tracking job asks. The shipped list is empty: no real tracking engine adapter
 * exists yet and AI_VISIBILITY_LIVE_ENABLED is false, so a pass finds nothing to run and calls nothing.
 * Tests inject fake engines here.
 */
export type TrackingEngines = () => readonly TrackingEngine[];
export const NO_TRACKING_ENGINES: TrackingEngines = () => [];

export function buildJobsConfigs(
  pool: pg.Pool,
  settings: JobsSettings,
  trackingEngines: TrackingEngines = NO_TRACKING_ENGINES,
  now: () => Date = () => new Date(),
): {
  dispatch?: DispatchConfig;
  reaper?: ReaperConfig;
  retention?: RetentionConfig;
  tracking?: TrackingConfig;
} {
  const db = poolQueryable(pool);
  const out: {
    dispatch?: DispatchConfig;
    reaper?: ReaperConfig;
    retention?: RetentionConfig;
    tracking?: TrackingConfig;
  } = {};
  if (settings.tracking !== undefined) {
    const tracking = new AiTracking({ pool, quota: new AiQuota({ pool }) });
    out.tracking = {
      ...settings.tracking,
      list: (limit) => listTrackingWorkspaces(db, limit),
      run: async (workspaceId, plan) => {
        const engines = trackingEngines();
        if (engines.length === 0) return;
        await tracking.runWeek(workspaceId, { plan, engines, at: now() });
      },
    };
  }
  if (settings.dispatch !== undefined) {
    out.dispatch = {
      ...settings.dispatch,
      list: (minAgeSeconds, limit) => listQueuedRunsForDispatch(db, minAgeSeconds, limit),
    };
  }
  if (settings.reaper !== undefined) {
    out.reaper = {
      ...settings.reaper,
      reap: async (olderThanSeconds, limit) =>
        (await reapStaleRuns(db, olderThanSeconds, limit)).length,
    };
  }
  if (settings.retention !== undefined) {
    out.retention = {
      ...settings.retention,
      mark: (ageDays, limit) => markRetentionEligible(db, ageDays, limit),
    };
  }
  return out;
}
