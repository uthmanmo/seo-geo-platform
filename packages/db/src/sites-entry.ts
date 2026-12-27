// Z3.2: the narrow entry the web app imports (`@seo-geo/db/sites`). The full index also pulls in
// node-only code (embedded test helpers' neighbours, the audit sink) and uses `.js` specifiers that
// the Next.js bundler does not rewrite; this file uses `.ts` specifiers like the other packages the
// web app imports, and only exports what the sites screens need.
export {
  archiveSite,
  createSite,
  renameSite,
  DomainTakenError,
  getSite,
  getVerification,
  latestVerification,
  listSites,
  type SiteRow,
  type SiteStatus,
  type VerificationRow,
} from "./sv-sites.ts";
export { recordVerification, startVerification } from "./sv-verification.ts";
export {
  auditHistoryPage,
  completedRunById,
  latestRun,
  recentRuns,
  runCreditsCharged,
  runFindings,
  type AuditRunRow,
  type RunFindings,
  type RunStatus,
} from "./sv-audit-read.ts";
export {
  ActiveRunExistsError,
  BadIdempotencyKeyError,
  createAuditRun,
  SiteNotVerifiedError,
  type CreatedRun,
} from "./sv-audit-run.ts";
export { requestRunCancel, requestSiteRunCancel, type CancelOutcome } from "./sv-audit-cancel.ts";
export { diffCompletedRun, type DiffCode, type RunDiff } from "./sv-audit-diff.ts";
export {
  createScheduledAuditRun,
  listDueWeeklyAuditSites,
  setWeeklyAuditEnabled,
  weeklyAuditKey,
  type DueSite,
  type ScheduledRun,
} from "./sv-audit-schedule.ts";
export {
  FREE_TOOL_AI_READINESS,
  freeToolUrlHash,
  latestFreeToolRun,
  recordFreeToolRun,
  type FreeToolFinding,
  type FreeToolResult,
  type FreeToolRun,
} from "./free-tool-runs.ts";
