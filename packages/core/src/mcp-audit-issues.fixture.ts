import { FINDING_META, SEVERITY_PROVISIONAL, metaFor, type Severity } from "./audit-report.js";

interface Actor {
  subjectId: string;
  workspaceId: string;
}

interface LatestIssuesSnapshot {
  workspaceId: string;
  siteId: string;
  asOf: string;
  partial: boolean;
  issues: readonly { code: string; pages: number }[];
}

export interface McpAuditIssuesFixtureInput {
  context: Actor & { scopes: readonly string[] };
  siteId: string;
  limit: number;
  readLatest: (actor: Actor, siteId: string) => Promise<LatestIssuesSnapshot | null>;
}

export type McpAuditIssuesFixtureResult =
  | {
      status: "ok";
      source: "saved_audit";
      siteId: string;
      asOf: string;
      partial: boolean;
      severityProvisional: boolean;
      issues: { code: string; severity: Severity; pages: number }[];
    }
  | { status: "forbidden" | "unavailable" | "no_data" };

export const maxFixtureIssues = 100;
const siteIdentifier = /^[a-zA-Z0-9_-]{1,128}$/;
const date = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;

export function validFixtureIssueArguments(site: unknown, limit: unknown): site is string {
  return (
    typeof site === "string" &&
    siteIdentifier.test(site) &&
    typeof limit === "number" &&
    Number.isSafeInteger(limit) &&
    limit > 0 &&
    limit <= maxFixtureIssues
  );
}

/** Unmounted read. The synthetic server selects only the latest audit, never a client-chosen run. */
export async function listMcpFixtureAuditIssues({
  context,
  siteId,
  limit,
  readLatest,
}: McpAuditIssuesFixtureInput): Promise<McpAuditIssuesFixtureResult> {
  const { subjectId, workspaceId, scopes } = context;
  if (
    !subjectId ||
    !workspaceId ||
    !scopes.includes("audit:read") ||
    !validFixtureIssueArguments(siteId, limit)
  ) {
    return { status: "forbidden" };
  }
  try {
    const report = await readLatest({ subjectId, workspaceId }, siteId);
    if (report === null) return { status: "no_data" };
    if (
      report.workspaceId !== workspaceId ||
      report.siteId !== siteId ||
      typeof report.asOf !== "string" ||
      !date.test(report.asOf) ||
      new Date(report.asOf).toISOString() !== report.asOf ||
      typeof report.partial !== "boolean" ||
      report.issues.length > maxFixtureIssues
    ) {
      return { status: "unavailable" };
    }
    const seen = new Set<string>();
    const issues = [];
    for (const { code, pages } of report.issues) {
      if (
        typeof code !== "string" ||
        (!Object.hasOwn(FINDING_META, code) && !/^http_status_[1-5]\d{2}$/.test(code)) ||
        seen.has(code) ||
        !Number.isSafeInteger(pages) ||
        pages <= 0
      ) {
        return { status: "unavailable" };
      }
      seen.add(code);
      issues.push({ code, pages, severity: metaFor(code).severity });
    }
    return {
      status: "ok",
      source: "saved_audit",
      asOf: report.asOf,
      siteId,
      partial: report.partial || issues.length > limit,
      severityProvisional: SEVERITY_PROVISIONAL,
      issues: issues.slice(0, limit),
    };
  } catch {
    return { status: "unavailable" };
  }
}
