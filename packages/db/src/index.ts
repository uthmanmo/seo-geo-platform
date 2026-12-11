// Production-safe exports only. The embedded PostgreSQL helper (embedded.ts) is a development
// convenience and is deliberately NOT exported here: import it only from dev scripts and tests.
export { checkCapabilities, type CapabilityReport } from "./capabilities.js";
export {
  createSvHooks,
  monthStartUtc,
  type Queryable,
  type SvHooks,
  type SvHooksOptions,
  type WithTenant,
} from "./sv-usage.js";
export {
  recordVerification,
  startVerification,
  type Outcome as VerificationOutcome,
  type Recorded as VerificationRecorded,
  type StartedVerification,
  type StartInput as StartVerificationInput,
} from "./sv-verification.js";
export {
  createDbAuditSink,
  loadNextQueuedRun,
  loadQueuedRun,
  type DbAuditSink,
  type QueuedRunRow,
  type SinkFinding,
} from "./sv-audit-sink.js";
export {
  archiveSite,
  createSite,
  DomainTakenError,
  getSite,
  getVerification,
  latestVerification,
  listSites,
  type SiteRow,
  type SiteStatus,
  type VerificationRow,
} from "./sv-sites.js";
export {
  latestRun,
  recentRuns,
  runCreditsCharged,
  runFindings,
  type AuditRunRow,
  type RunFindings,
  type RunStatus,
} from "./sv-audit-read.js";
export {
  ActiveRunExistsError,
  BadIdempotencyKeyError,
  createAuditRun,
  IDEMPOTENCY_KEY,
  SiteNotVerifiedError,
  type CreateAuditRunInput,
  type CreatedRun,
} from "./sv-audit-run.js";
export {
  createCancelSignal,
  isCancelRequested,
  reapStaleRuns,
  requestRunCancel,
  type CancelOutcome,
  type ReapedRun,
} from "./sv-audit-cancel.js";
export { markRetentionEligible } from "./sv-audit-retention.js";
export { listQueuedRunsForDispatch, type DispatchCandidate } from "./sv-audit-dispatch.js";
export { diffLastCompletedRuns, type DiffCode, type RunDiff } from "./sv-audit-diff.js";
export {
  createScheduledAuditRun,
  listDueWeeklyAuditSites,
  setWeeklyAuditEnabled,
  weeklyAuditKey,
  type DueSite,
  type ScheduledRun,
} from "./sv-audit-schedule.js";
export { listTrackingWorkspaces, type TrackingWorkspace } from "./ai-tracking-workspaces.js";
export {
  FREE_TOOL_AI_READINESS,
  freeToolUrlHash,
  latestFreeToolRun,
  recordFreeToolRun,
  type FreeToolFinding,
  type FreeToolResult,
  type FreeToolRun,
} from "./free-tool-runs.js";
export { createGooglePendingStore } from "./google-pending.js";
export { storeGoogleSelection, markGoogleDisconnected } from "./google-selection.js";
export { createGoogleDraftStore } from "./google-drafts.js";
export { readGoogleConnectionStatus } from "./google-connection-status.js";
export {
  readCurrentGoogleDailyReport,
  readGoogleDailyReportWindow,
} from "./google-daily-report-store.js";
