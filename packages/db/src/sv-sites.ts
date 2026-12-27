// Z3.1: reads and writes for sv_sites, run inside the caller's tenant transaction so row level
// security applies (read: any member; write: owner or admin, or the job with no user). Domains,
// statuses and the archived-forever rule are enforced by the database; this file adds nothing to
// them. No DELETE anywhere: a site is archived, never removed (zero-delete rule).
import type { Queryable } from "./sv-usage.js";

export type SiteStatus = "pending" | "verified" | "archived";

export interface SiteRow {
  id: string;
  domain: string;
  displayName: string;
  status: SiteStatus;
  verifiedAt: Date | null;
  archivedAt: Date | null;
  createdAt: Date;
  /** US-1.4: the workspace turned the weekly scheduled audit on for this site (0038). */
  weeklyAuditEnabled: boolean;
}

const SITE_COLUMNS =
  "id, domain::text as domain, display_name, status, verified_at, archived_at, created_at, weekly_audit_enabled";

function asDate(value: unknown): Date | null {
  if (value instanceof Date) return value;
  return typeof value === "string" ? new Date(value) : null;
}

function mustDate(value: unknown): Date {
  const parsed = asDate(value);
  if (parsed === null) throw new Error("a not-null timestamp column came back null");
  return parsed;
}

function toSite(row: Record<string, unknown>): SiteRow {
  return {
    id: String(row.id),
    domain: String(row.domain),
    displayName: String(row.display_name),
    status: row.status as SiteStatus,
    verifiedAt: asDate(row.verified_at),
    archivedAt: asDate(row.archived_at),
    createdAt: mustDate(row.created_at),
    weeklyAuditEnabled: row.weekly_audit_enabled === true,
  };
}

/** Live sites first (pending, then verified), archived last, newest first inside each group. */
export async function listSites(db: Queryable, workspaceId: string): Promise<SiteRow[]> {
  const r = await db.query(
    `select ${SITE_COLUMNS} from sv_sites where workspace_id = $1
     order by (status = 'archived'), status, created_at desc`,
    [workspaceId],
  );
  return r.rows.map(toSite);
}

export async function getSite(
  db: Queryable,
  workspaceId: string,
  siteId: string,
): Promise<SiteRow | null> {
  const r = await db.query(
    `select ${SITE_COLUMNS} from sv_sites where id = $1 and workspace_id = $2`,
    [siteId, workspaceId],
  );
  const row = r.rows[0];
  return row === undefined ? null : toSite(row);
}

/** A live (non-archived) site with this domain already exists in the workspace. */
export class DomainTakenError extends Error {
  constructor(readonly domain: string) {
    super("domain_already_added");
    this.name = "DomainTakenError";
  }
}

/**
 * Adds a site in status pending. The display name is the name the owner typed, or the domain when
 * they left it empty. A unique index makes a live duplicate a 23505, mapped to DomainTakenError; an archived
 * site with the same domain does not block a new row.
 */
export async function createSite(
  db: Queryable,
  input: { workspaceId: string; domain: string; createdBy: string; displayName?: string },
): Promise<SiteRow> {
  try {
    const r = await db.query(
      `insert into sv_sites (workspace_id, domain, display_name, created_by)
       values ($1, $2, $3, $4) returning ${SITE_COLUMNS}`,
      [input.workspaceId, input.domain, input.displayName ?? input.domain, input.createdBy],
    );
    const row = r.rows[0];
    if (row === undefined) throw new Error("insert returned no row");
    return toSite(row);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      (error as { code?: string }).code === "23505"
    ) {
      throw new DomainTakenError(input.domain);
    }
    throw error;
  }
}

/**
 * Sets the display name of a live site; a null name falls back to the domain. Returns false when the
 * site does not exist, belongs to another workspace, or is archived (an archived site is read-only).
 */
export async function renameSite(
  db: Queryable,
  workspaceId: string,
  siteId: string,
  displayName: string | null,
): Promise<boolean> {
  const r = await db.query(
    `update sv_sites set display_name = coalesce($3::text, domain)
     where id = $1 and workspace_id = $2 and status <> 'archived'`,
    [siteId, workspaceId, displayName],
  );
  return (r.rowCount ?? 0) > 0;
}

/** Archives a live site. Returns false when the site does not exist or is already archived. */
export async function archiveSite(
  db: Queryable,
  workspaceId: string,
  siteId: string,
): Promise<boolean> {
  const r = await db.query(
    `update sv_sites set status = 'archived', archived_at = now()
     where id = $1 and workspace_id = $2 and status <> 'archived'`,
    [siteId, workspaceId],
  );
  return (r.rowCount ?? 0) > 0;
}

export interface VerificationRow {
  id: string;
  siteId: string;
  method: string;
  token: string;
  status: "pending" | "verified" | "failed" | "expired";
  expiresAt: Date;
  checkedAt: Date | null;
  failureCode: string | null;
  createdAt: Date;
}

/** The newest ownership check of a site, or null when none was started. */
export async function latestVerification(
  db: Queryable,
  workspaceId: string,
  siteId: string,
): Promise<VerificationRow | null> {
  const r = await db.query(
    `select id, site_id, method, token, status, expires_at, checked_at, failure_code, created_at
     from sv_site_verifications where site_id = $1 and workspace_id = $2
     order by created_at desc limit 1`,
    [siteId, workspaceId],
  );
  return toVerification(r.rows[0]);
}

function toVerification(row: Record<string, unknown> | undefined): VerificationRow | null {
  if (row === undefined) return null;
  return {
    id: String(row.id),
    siteId: String(row.site_id),
    method: String(row.method),
    token: String(row.token),
    status: row.status as VerificationRow["status"],
    expiresAt: mustDate(row.expires_at),
    checkedAt: asDate(row.checked_at),
    failureCode: typeof row.failure_code === "string" ? row.failure_code : null,
    createdAt: mustDate(row.created_at),
  };
}
/** One ownership check by id, or null. Same row shape as latestVerification. */
export async function getVerification(
  db: Queryable,
  workspaceId: string,
  verificationId: string,
): Promise<VerificationRow | null> {
  const r = await db.query(
    `select id, site_id, method, token, status, expires_at, checked_at, failure_code, created_at
     from sv_site_verifications where id = $1 and workspace_id = $2`,
    [verificationId, workspaceId],
  );
  return toVerification(r.rows[0]);
}
