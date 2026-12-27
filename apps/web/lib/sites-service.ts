import { firstPartyHistoryAccess } from "@seo-geo/core/first-party-history-access";
import { configuredAuditEntitlement } from "./audit-history-entitlement";
// Z3.2: the web app's site service. Every function goes through withMember, so the database
// policies decide (read: any member; write: owner or admin). The ownership check is the only
// network call: it fetches the user's OWN site, and only when the user presses "check now".
import { resolveTxt } from "node:dns/promises";
import type pg from "pg";
import { readWorkspacePlan, type WorkspacePlan } from "@seo-geo/credits";
import type { RunDiff } from "@seo-geo/db/sites";
import { safeFetch } from "@seo-geo/core/net";
import {
  createVerifier,
  describeChallenge,
  generateToken,
  type Challenge,
  type VerificationMethod,
} from "@seo-geo/core/site-verification";
import {
  archiveSite,
  createSite,
  DomainTakenError,
  renameSite,
  getSite,
  getVerification,
  latestVerification,
  listSites,
  recordVerification,
  runCreditsCharged,
  runFindings,
  startVerification,
  type AuditRunRow,
  type SiteRow,
  type VerificationRow,
} from "@seo-geo/db/sites";
import { buildAuditReport, type AuditReport } from "@seo-geo/core/audit-report";
import { isUuid, TenantError, withMember } from "@seo-geo/tenancy";
import { getPool } from "./db-pool";
import { normalizeDomainInput } from "./domain-input";
import { selectAuditRuns, type AuditHistoryQuery } from "./audit-run-visibility";

/** How long a challenge stays valid. Provisional config: the real number is an open product decision. */
export const VERIFICATION_TTL_HOURS = 72; // TO VERIFY with the owner

export type SiteError = "invalid" | "duplicate" | "forbidden" | "generic";

/** The same rule as the browser-safe input normalizer, under the name the server uses. */
export const normalizeDomain = normalizeDomainInput;

function isCheckViolation(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && (error as { code?: string }).code === "23514"
  );
}

export async function listWorkspaceSites(userId: string, workspaceId: string): Promise<SiteRow[]> {
  return withMember(getPool(), userId, workspaceId, "viewer", (client) =>
    listSites(client, workspaceId),
  );
}

export interface SiteDetail {
  site: SiteRow;
  verification: VerificationRow | null;
}

export async function getWorkspaceSite(
  userId: string,
  workspaceId: string,
  siteId: string,
): Promise<SiteDetail | null> {
  return withMember(getPool(), userId, workspaceId, "viewer", async (client) => {
    const site = await getSite(client, workspaceId, siteId);
    if (site === null) return null;
    return { site, verification: await latestVerification(client, workspaceId, siteId) };
  });
}

/**
 * The optional display name the owner typed: trimmed, inner runs of whitespace collapsed, and the
 * database's 1..120 character rule applied here so a bad name is "invalid" rather than a 23514.
 * An empty value means "use the domain"; `false` means the value was not a usable name.
 */
export function siteDisplayName(value: unknown): string | undefined | false {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") return false;
  const name = value.replace(/\s+/g, " ").trim();
  if (name === "") return undefined;
  if (name.length > 120) return false;
  return name;
}

export type AddSiteResult = { ok: true; site: SiteRow } | { ok: false; error: SiteError };

export async function addSite(
  userId: string,
  workspaceId: string,
  rawDomain: string,
  rawName?: unknown,
): Promise<AddSiteResult> {
  const domain = normalizeDomain(rawDomain);
  if (domain === null) return { ok: false, error: "invalid" };
  const displayName = siteDisplayName(rawName);
  if (displayName === false) return { ok: false, error: "invalid" };
  try {
    const site = await withMember(getPool(), userId, workspaceId, "admin", (client) =>
      createSite(client, {
        workspaceId,
        domain,
        createdBy: userId,
        ...(displayName === undefined ? {} : { displayName }),
      }),
    );
    return { ok: true, site };
  } catch (error) {
    if (error instanceof DomainTakenError) return { ok: false, error: "duplicate" };
    if (error instanceof TenantError) return { ok: false, error: "forbidden" };
    if (isCheckViolation(error)) return { ok: false, error: "invalid" };
    return { ok: false, error: "generic" };
  }
}

export type RenameSiteResult = { ok: true } | { ok: false; error: SiteError };

/** Owner or admin: sets the name the site is shown with. An empty value falls back to the domain. */
export async function renameWorkspaceSite(
  userId: string,
  workspaceId: string,
  siteId: string,
  rawName: unknown,
): Promise<RenameSiteResult> {
  if (!isUuid(siteId)) return { ok: false, error: "invalid" };
  const displayName = siteDisplayName(rawName);
  if (displayName === false) return { ok: false, error: "invalid" };
  try {
    const changed = await withMember(getPool(), userId, workspaceId, "admin", (client) =>
      renameSite(client, workspaceId, siteId, displayName ?? null),
    );
    return changed ? { ok: true } : { ok: false, error: "invalid" };
  } catch (error) {
    if (error instanceof TenantError) return { ok: false, error: "forbidden" };
    if (isCheckViolation(error)) return { ok: false, error: "invalid" };
    return { ok: false, error: "generic" };
  }
}

/** True when archived; false when the site is missing or archived already. Errors bubble. */
export async function archiveWorkspaceSite(
  userId: string,
  workspaceId: string,
  siteId: string,
): Promise<boolean> {
  return withMember(getPool(), userId, workspaceId, "admin", (client) =>
    archiveSite(client, workspaceId, siteId),
  );
}

export type StartCheckResult =
  | { ok: true; verification: VerificationRow; challenge: Challenge }
  | { ok: false; error: SiteError | "archived" };

/** Starts a new ownership challenge. Allowed on pending and verified sites (re-verify), not archived. */
export async function startSiteCheck(
  userId: string,
  workspaceId: string,
  siteId: string,
  method: VerificationMethod,
): Promise<StartCheckResult> {
  try {
    return await withMember(getPool(), userId, workspaceId, "admin", async (client) => {
      const site = await getSite(client, workspaceId, siteId);
      if (site === null) throw new TenantError("forbidden");
      if (site.status === "archived") return { ok: false as const, error: "archived" as const };
      const verification = await startVerification(client, {
        workspaceId,
        siteId,
        method,
        token: generateToken(),
        ttlHours: VERIFICATION_TTL_HOURS,
        now: new Date(),
      });
      return {
        ok: true as const,
        verification: {
          id: verification.id,
          siteId,
          method,
          token: verification.token,
          status: "pending" as const,
          expiresAt: verification.expiresAt,
          checkedAt: null,
          failureCode: null,
          createdAt: new Date(),
        },
        challenge: describeChallenge(site.domain, method, verification.token),
      };
    });
  } catch (error) {
    if (error instanceof TenantError) return { ok: false, error: "forbidden" };
    return { ok: false, error: "generic" };
  }
}

export type CheckResult =
  | {
      ok: true;
      recorded: "verified" | "failed" | "expired" | "domain_already_verified";
      code: string | null;
    }
  | { ok: false; error: "not_found" | "forbidden" | "generic" };

const verifier = createVerifier({
  fetchUrl: async (url) => {
    const r = await safeFetch(url, { maxBytes: 512 * 1024, timeoutMs: 10_000 });
    return { status: r.status, body: r.body, url: r.url };
  },
  resolveTxt: (name) => resolveTxt(name),
});

/**
 * Reads the selected site's pending challenge, checks that site, then records the
 * outcome. The read and the record are two short transactions: a slow site never holds one open.
 */
export async function runSiteCheck(
  userId: string,
  workspaceId: string,
  siteId: string,
  verificationId: string,
  pool: pg.Pool = getPool(),
): Promise<CheckResult> {
  let pending: { domain: string; verification: VerificationRow } | null;
  try {
    pending = await withMember(pool, userId, workspaceId, "admin", async (client) => {
      const verification = await getVerification(client, workspaceId, verificationId);
      if (verification?.status !== "pending" || verification.siteId !== siteId) return null;
      const site = await getSite(client, workspaceId, siteId);
      return site === null || site.status === "archived"
        ? null
        : { domain: site.domain, verification };
    });
  } catch (error) {
    if (error instanceof TenantError) return { ok: false, error: "forbidden" };
    return { ok: false, error: "generic" };
  }
  if (pending === null) return { ok: false, error: "not_found" };

  const outcome = await verifier({
    domain: pending.domain,
    method: pending.verification.method as VerificationMethod,
    token: pending.verification.token,
    expiresAt: pending.verification.expiresAt,
    now: new Date(),
  });

  try {
    const recorded: Awaited<ReturnType<typeof recordVerification>> = await withMember(
      pool,
      userId,
      workspaceId,
      "admin",
      (client) => recordVerification(client, { verificationId, outcome, now: new Date() }),
    );
    return {
      ok: true as const,
      recorded,
      code: outcome.ok ? null : outcome.code,
    };
  } catch (error) {
    if (error instanceof Error && error.message === "verification is already final") {
      return { ok: false as const, error: "not_found" as const };
    }
    if (error instanceof TenantError) return { ok: false as const, error: "forbidden" as const };
    return { ok: false as const, error: "generic" as const };
  }
}

/** Findings read for one report. A run past this many is shown from the first ones; totals stay complete. */
export const FINDINGS_CAP = 5000;
export const SAMPLE_URLS = 3;

export interface SiteAudit {
  site: SiteRow;
  run: AuditRunRow | null;
  /** Only this page of runs visible under server-side access policy, newest first. */
  runs: AuditRunRow[];
  history: { older: string | null; pastFirstPage: boolean; before: string | undefined } | null;
  historical: boolean;
  report: AuditReport | null;
  /** Findings in the run, all of them. */
  total: number;
  truncated: boolean;
  /** Credits the ledger charged for the displayed run (analyzed pages). Null when no charge is recorded. */
  creditsCharged: number | null;
  /** The workspace plan (drives the audit page cap shown before a start). */
  plan: WorkspacePlan;
  /** US-1.4: what changed from the preceding completed run to the displayed run. */
  diff: RunDiff | null;
}

/** The current or entitled selected completed audit, with a bounded history list when allowed. */
export async function getSiteAudit(
  userId: string,
  workspaceId: string,
  siteId: string,
  query?: AuditHistoryQuery,
): Promise<SiteAudit | null> {
  const plan = await readWorkspacePlan(getPool(), workspaceId);
  return withMember(getPool(), userId, workspaceId, "viewer", async (client) => {
    const site = await getSite(client, workspaceId, siteId);
    if (site === null) return null;
    // The successful viewer transaction is membership evidence; the plan above is for display only.
    const member = { userId, workspaceId };
    const paid = configuredAuditEntitlement(
      process.env.AUDIT_HISTORY_ENTITLEMENTS,
      workspaceId,
      new Date(),
    );
    const access = firstPartyHistoryAccess(member, member, paid);
    if (access === null) return null;
    const selection = await selectAuditRuns(client, workspaceId, siteId, access, query);
    if (selection === null) return null;
    const { runs, run, history, historical, comparison } = selection;
    if (run?.status !== "completed") {
      return {
        site,
        run,
        runs,
        history,
        historical,
        report: null,
        total: 0,
        truncated: false,
        creditsCharged: null,
        plan,
        diff: null,
      };
    }
    const found = await runFindings(client, workspaceId, run.id, FINDINGS_CAP);
    return {
      site,
      run,
      runs,
      history,
      historical,
      report: buildAuditReport(found.rows, { sampleSize: SAMPLE_URLS }),
      total: found.total,
      truncated: found.total > found.rows.length,
      creditsCharged: await runCreditsCharged(client, workspaceId, run.id),
      plan,
      diff: await comparison(),
    };
  });
}
