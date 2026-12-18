// P1-01A: starts an audit run for a verified site. Owner or admin only (withMember "admin", then the
// database policy checks again). The service does NOT send a job and does NOT start a crawl: that is
// WO-P1-01B, and the crawl flag stays off. Errors are fixed codes, never database messages.
import type pg from "pg";
import {
  ActiveRunExistsError,
  BadIdempotencyKeyError,
  createAuditRun,
  requestSiteRunCancel,
  setWeeklyAuditEnabled,
  SiteNotVerifiedError,
  type CancelOutcome,
} from "@seo-geo/db/sites";
import { TenantError, withMember } from "@seo-geo/tenancy";
import { getPool } from "./db-pool";
import { RULES, withinLimit } from "./rate-limits";

export type StartAuditError =
  "forbidden" | "site_not_verified" | "active_run_exists" | "rate_limited" | "invalid" | "generic";

export type StartAuditResult =
  { ok: true; runId: string; created: boolean } | { ok: false; error: StartAuditError };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function mapStartError(error: unknown): StartAuditError {
  if (error instanceof TenantError) return "forbidden";
  if (error instanceof SiteNotVerifiedError) return "site_not_verified";
  if (error instanceof ActiveRunExistsError) return "active_run_exists";
  if (error instanceof BadIdempotencyKeyError) return "invalid";
  // The table policy refuses a user who is not owner or admin with 42501.
  if (typeof error === "object" && error !== null && (error as { code?: string }).code === "42501")
    return "forbidden";
  return "generic";
}

export interface StartAuditDeps {
  exec?: <T>(
    userId: string,
    workspaceId: string,
    work: (client: pg.PoolClient) => Promise<T>,
  ) => Promise<T>;
  limit?: (userId: string) => Promise<boolean>;
}

/**
 * The idempotency key is made by the caller (for example one uuid per button press), so a repeated
 * request returns the same run. Every call, a replay too, counts against the per-user limit.
 */
export async function startAudit(
  userId: string,
  workspaceId: string,
  siteId: string,
  idempotencyKey: string,
  deps: StartAuditDeps = {},
): Promise<StartAuditResult> {
  if (!UUID.test(siteId)) return { ok: false, error: "invalid" };
  const limit = deps.limit ?? ((id: string) => withinLimit(RULES.auditStart, id));
  if (!(await limit(userId))) return { ok: false, error: "rate_limited" };
  const exec =
    deps.exec ??
    (<T>(u: string, w: string, work: (client: pg.PoolClient) => Promise<T>) =>
      withMember(getPool(), u, w, "admin", work));
  try {
    const run = await exec(userId, workspaceId, (client) =>
      createAuditRun(client, { workspaceId, siteId, requestedBy: userId, idempotencyKey }),
    );
    return { ok: true, runId: run.runId, created: run.created };
  } catch (error) {
    return { ok: false, error: mapStartError(error) };
  }
}

export type CancelAuditError = "forbidden" | "not_found" | "invalid" | "generic";

export type CancelAuditResult =
  { ok: true; outcome: CancelOutcome } | { ok: false; error: CancelAuditError };

export function mapCancelError(error: unknown): CancelAuditError {
  if (error instanceof TenantError) return "forbidden";
  // The database function refuses a user who is not owner or admin with 42501.
  if (typeof error === "object" && error !== null && (error as { code?: string }).code === "42501")
    return "forbidden";
  return "generic";
}

/**
 * P1-01C: owner or admin cancels a run of the displayed site in their workspace. A queued run is canceled at once; a
 * running one is asked to stop and ends as canceled with its partial findings. A finished run is
 * left unchanged (outcome "finished"). Errors are fixed codes, never database messages.
 */
export async function cancelAudit(
  userId: string,
  workspaceId: string,
  siteId: string,
  runId: string,
  deps: StartAuditDeps = {},
): Promise<CancelAuditResult> {
  if (!UUID.test(siteId) || !UUID.test(runId)) return { ok: false, error: "invalid" };
  const exec =
    deps.exec ??
    (<T>(u: string, w: string, work: (client: pg.PoolClient) => Promise<T>) =>
      withMember(getPool(), u, w, "admin", work));
  try {
    const outcome = await exec(userId, workspaceId, (client) =>
      requestSiteRunCancel(client, { workspaceId, siteId, runId }),
    );
    return outcome === "not_found" ? { ok: false, error: "not_found" } : { ok: true, outcome };
  } catch (error) {
    return { ok: false, error: mapCancelError(error) };
  }
}

export type WeeklyAuditError = "forbidden" | "not_found" | "invalid" | "generic";

export type WeeklyAuditResult = { ok: true } | { ok: false; error: WeeklyAuditError };

/**
 * US-1.4: turns the weekly scheduled audit on or off for one site. Owner or admin only (withMember
 * "admin", then the database policy checks again). Scheduling only creates queued runs when the
 * weekly pass fires; nothing is crawled while the crawl switch is off.
 */
export async function setWeeklyAudit(
  userId: string,
  workspaceId: string,
  siteId: string,
  enabled: boolean,
  deps: StartAuditDeps = {},
): Promise<WeeklyAuditResult> {
  if (!UUID.test(siteId)) return { ok: false, error: "invalid" };
  const exec =
    deps.exec ??
    (<T>(u: string, w: string, work: (client: pg.PoolClient) => Promise<T>) =>
      withMember(getPool(), u, w, "admin", work));
  try {
    const changed = await exec(userId, workspaceId, (client) =>
      setWeeklyAuditEnabled(client, { workspaceId, siteId, enabled }),
    );
    return changed ? { ok: true } : { ok: false, error: "not_found" };
  } catch (error) {
    if (error instanceof TenantError) return { ok: false, error: "forbidden" };
    if (
      typeof error === "object" &&
      error !== null &&
      (error as { code?: string }).code === "42501"
    )
      return { ok: false, error: "forbidden" };
    return { ok: false, error: "generic" };
  }
}
