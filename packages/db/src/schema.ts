import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  foreignKey,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

// Drizzle mirror of the hand-written SQL migrations (packages/db/migrations). The SQL is the
// source of truth for constraints, RLS, roles and triggers. A test compares tables and columns
// here with the migrated database so the two cannot drift apart silently.

const citext = customType<{ data: string }>({
  dataType() {
    return "citext";
  },
});

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: citext("email").notNull().unique(),
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  passwordHash: text("password_hash"),
  displayName: text("display_name"),
  locale: text("locale").notNull().default("ar"),
  numberingSystem: text("numbering_system").notNull().default("latn"),
  isDisabled: boolean("is_disabled").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const oauthAccounts = pgTable(
  "oauth_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
  },
  (t) => [unique().on(t.provider, t.providerAccountId)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    userAgent: text("user_agent"),
    ipHash: text("ip_hash"),
    createdAt: createdAt(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    totpEnrollmentAt: timestamp("totp_enrollment_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const emailTokens = pgTable("email_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  email: citext("email").notNull(),
  purpose: text("purpose").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  workspaceId: uuid("workspace_id"),
  role: text("role"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const userMfa = pgTable("user_mfa", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  secretEnc: text("secret_enc").notNull(),
  enabledAt: timestamp("enabled_at", { withTimezone: true }),
  removedAt: timestamp("removed_at", { withTimezone: true }),
  lastCounter: bigint("last_counter", { mode: "number" }).notNull().default(-1),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  createdAt: createdAt(),
});

export const mfaPendingLogins = pgTable("mfa_pending_logins", {
  id: uuid("id").primaryKey().defaultRandom(),
  tokenHash: text("token_hash").notNull().unique(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const mfaRecoveryCodes = pgTable(
  "mfa_recovery_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    codeHash: text("code_hash").notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [unique().on(t.userId, t.codeHash)],
);

export const workspaces = pgTable("workspaces", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  createdBy: uuid("created_by")
    .notNull()
    .references(() => users.id),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  plan: text("plan").notNull().default("basic"),
});

export const memberships = pgTable(
  "memberships",
  {
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.userId] }),
    index("memberships_user_idx").on(t.userId),
  ],
);

export const creditReservations = pgTable(
  "credit_reservations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    amount: bigint("amount", { mode: "bigint" }).notNull(),
    status: text("status").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    finalizedAt: timestamp("finalized_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("credit_reservations_status_expires_idx").on(t.status, t.expiresAt),
    index("credit_reservations_workspace_idx").on(t.workspaceId),
  ],
);

export const creditLedger = pgTable(
  "credit_ledger",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    kind: text("kind").notNull(),
    amount: bigint("amount", { mode: "bigint" }).notNull(),
    reservationId: uuid("reservation_id").references(() => creditReservations.id),
    idempotencyKey: text("idempotency_key").notNull(),
    reason: text("reason"),
    meta: jsonb("meta")
      .notNull()
      .default(sql`'{}'::jsonb`),
    createdAt: createdAt(),
  },
  (t) => [
    unique().on(t.workspaceId, t.idempotencyKey),
    index("credit_ledger_workspace_created_idx").on(t.workspaceId, t.createdAt, t.id),
    index("credit_ledger_workspace_reservation_idx").on(t.workspaceId, t.reservationId),
  ],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: bigint("id", { mode: "bigint" }).primaryKey().generatedAlwaysAsIdentity(),
    workspaceId: uuid("workspace_id"),
    actorUserId: uuid("actor_user_id"),
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    ipHash: text("ip_hash"),
    meta: jsonb("meta")
      .notNull()
      .default(sql`'{}'::jsonb`),
    createdAt: createdAt(),
  },
  (t) => [index("audit_log_workspace_created_idx").on(t.workspaceId, t.createdAt)],
);

export const featureFlags = pgTable("feature_flags", {
  key: text("key").primaryKey(),
  enabled: boolean("enabled").notNull().default(false),
  rolloutPercent: integer("rollout_percent").notNull().default(0),
  workspaceAllowlist: uuid("workspace_allowlist")
    .array()
    .notNull()
    .default(sql`'{}'::uuid[]`),
});

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  hits: integer("hits").notNull(),
});

export const authThrottle = pgTable("auth_throttle", {
  key: text("key").primaryKey(),
  failures: integer("failures").notNull(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  lockedUntil: timestamp("locked_until", { withTimezone: true })
    .notNull()
    .default(sql`'epoch'`),
});

export const staffMembers = pgTable("staff_members", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "restrict" }),
  grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
  note: text("note").notNull(),
  staffRole: text("staff_role"),
});

export const svSites = pgTable(
  "sv_sites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    domain: citext("domain").notNull(),
    displayName: text("display_name").notNull(),
    status: text("status").notNull().default("pending"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    weeklyAuditEnabled: boolean("weekly_audit_enabled").notNull().default(false),
    weeklyAuditLastAt: timestamp("weekly_audit_last_at", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique().on(t.id, t.workspaceId),
    index("sv_sites_workspace_idx").on(t.workspaceId, t.createdAt),
  ],
);

export const svSiteVerifications = pgTable(
  "sv_site_verifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    siteId: uuid("site_id").notNull(),
    method: text("method").notNull(),
    token: text("token").notNull(),
    status: text("status").notNull().default("pending"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    checkedAt: timestamp("checked_at", { withTimezone: true }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    failureCode: text("failure_code"),
    createdAt: createdAt(),
  },
  (t) => [index("sv_site_verifications_site_idx").on(t.siteId, t.createdAt)],
);

export const svDataProviders = pgTable("sv_data_providers", {
  id: text("id").primaryKey(),
  category: text("category").notNull(),
  displayName: text("display_name").notNull(),
  method: text("method").notNull(),
  freeTier: text("free_tier").notNull(),
  defaultPrecision: text("default_precision").notNull(),
  enabled: boolean("enabled").notNull().default(false),
  legalFlag: text("legal_flag"),
  capabilities: jsonb("capabilities")
    .notNull()
    .default(sql`'{}'::jsonb`),
  capabilitiesCheckedAt: timestamp("capabilities_checked_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const svPlanLimits = pgTable(
  "sv_plan_limits",
  {
    planKey: text("plan_key").notNull(),
    limitKey: text("limit_key").notNull(),
    value: bigint("value", { mode: "bigint" }).notNull(),
    provisional: boolean("provisional").notNull().default(true),
    note: text("note"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.planKey, t.limitKey] })],
);

export const svProviderBindings = pgTable(
  "sv_provider_bindings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    category: text("category").notNull(),
    mode: text("mode").notNull().default("free"),
    chain: jsonb("chain")
      .notNull()
      .default(sql`'[]'::jsonb`),
    monthlyUsdCap: numeric("monthly_usd_cap", { precision: 12, scale: 2 }).notNull().default("0"),
    perRunUsdCap: numeric("per_run_usd_cap", { precision: 12, scale: 4 }).notNull().default("0"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique().on(t.workspaceId, t.category)],
);

export const svProviderUsage = pgTable(
  "sv_provider_usage",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    siteId: uuid("site_id"),
    providerId: text("provider_id")
      .notNull()
      .references(() => svDataProviders.id),
    units: numeric("units", { precision: 18, scale: 4 }).notNull(),
    unit: text("unit").notNull(),
    estCostUsd: numeric("est_cost_usd", { precision: 12, scale: 6 }),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sv_provider_usage_window_idx").on(t.workspaceId, t.providerId, t.occurredAt)],
);

export const aiTrackingRuns = pgTable(
  "ai_tracking_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    kind: text("kind").notNull(),
    period: text("period").notNull(),
    week: text("week").notNull(),
    promptId: uuid("prompt_id").notNull(),
    engine: text("engine").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    voidOf: uuid("void_of"),
    reason: text("reason"),
    createdAt: createdAt(),
  },
  (t) => [
    unique().on(t.workspaceId, t.idempotencyKey),
    unique().on(t.voidOf),
    index("ai_tracking_runs_period_idx").on(t.workspaceId, t.period, t.kind),
    index("ai_tracking_runs_slot_idx").on(t.workspaceId, t.promptId, t.engine, t.week),
  ],
);

export const aiCheckResults = pgTable(
  "ai_check_results",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    checkId: uuid("check_id").notNull(),
    requestedBy: uuid("requested_by")
      .notNull()
      .references(() => users.id),
    prompt: text("prompt").notNull(),
    lang: text("lang").notNull(),
    target: text("target").notNull(),
    costClass: text("cost_class").notNull(),
    requested: integer("requested").notNull(),
    returned: integer("returned").notNull(),
    mentioned: integer("mentioned").notNull(),
    creditsCharged: integer("credits_charged").notNull(),
    sources: jsonb("sources")
      .notNull()
      .default(sql`'[]'::jsonb`),
    createdAt: createdAt(),
  },
  (t) => [
    unique().on(t.workspaceId, t.checkId),
    index("ai_check_results_ws_created_idx").on(t.workspaceId, t.createdAt.desc()),
  ],
);

export const aiPrompts = pgTable(
  "ai_prompts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    prompt: text("prompt").notNull(),
    lang: text("lang").notNull(),
    target: text("target").notNull(),
    active: boolean("active").notNull().default(true),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique().on(t.workspaceId, t.id),
    index("ai_prompts_ws_idx").on(t.workspaceId, t.active, t.createdAt),
  ],
);

export const aiTrackingResults = pgTable(
  "ai_tracking_results",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id").notNull(),
    promptId: uuid("prompt_id").notNull(),
    engine: text("engine").notNull(),
    week: text("week").notNull(),
    runId: uuid("run_id")
      .notNull()
      .references(() => aiTrackingRuns.id),
    returned: integer("returned").notNull(),
    mentioned: integer("mentioned").notNull(),
    sources: jsonb("sources")
      .notNull()
      .default(sql`'[]'::jsonb`),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      columns: [t.workspaceId, t.promptId],
      foreignColumns: [aiPrompts.workspaceId, aiPrompts.id],
    }),
    unique().on(t.workspaceId, t.promptId, t.engine, t.week),
    unique().on(t.runId),
    index("ai_tracking_results_prompt_idx").on(t.workspaceId, t.promptId, t.week.desc()),
  ],
);

export const trackedKeywords = pgTable(
  "tracked_keywords",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    keyword: text("keyword").notNull(),
    lang: text("lang").notNull(),
    country: text("country").notNull(),
    domain: text("domain").notNull(),
    active: boolean("active").notNull().default(true),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique().on(t.workspaceId, t.id),
    index("tracked_keywords_ws_idx").on(t.workspaceId, t.active, t.createdAt),
  ],
);

export const keywordRanks = pgTable(
  "keyword_ranks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id").notNull(),
    keywordId: uuid("keyword_id").notNull(),
    week: text("week").notNull(),
    position: integer("position"),
    source: text("source").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      columns: [t.workspaceId, t.keywordId],
      foreignColumns: [trackedKeywords.workspaceId, trackedKeywords.id],
    }),
    unique().on(t.workspaceId, t.keywordId, t.week),
    index("keyword_ranks_keyword_idx").on(t.workspaceId, t.keywordId, t.week.desc()),
  ],
);

export const freeToolRuns = pgTable(
  "free_tool_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tool: text("tool").notNull(),
    urlHash: text("url_hash").notNull(),
    url: text("url").notNull(),
    result: jsonb("result").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("free_tool_runs_tool_url_hash_idx").on(t.tool, t.urlHash, t.createdAt)],
);

export const reports = pgTable(
  "reports",
  {
    id: uuid("id").primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    kind: text("kind").notNull(),
    lang: text("lang").notNull(),
    params: jsonb("params")
      .notNull()
      .default(sql`'{}'::jsonb`),
    result: jsonb("result").notNull(),
    credits: integer("credits").notNull(),
    source: text("source").notNull(),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("reports_ws_idx").on(t.workspaceId, t.createdAt.desc())],
);

export const engineCallLog = pgTable("engine_call_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  costClass: text("cost_class").notNull(),
  samplesRequested: integer("samples_requested").notNull(),
  samplesReturned: integer("samples_returned").notNull(),
  estUsd: numeric("est_usd", { precision: 12, scale: 6 }).notNull(),
  measuredUsd: numeric("measured_usd", { precision: 12, scale: 6 }),
  inputTokens: integer("input_tokens").notNull().default(0),
  outputTokens: integer("output_tokens").notNull().default(0),
  searchCalls: integer("search_calls").notNull().default(0),
  outcome: text("outcome").notNull(),
  errorCode: text("error_code"),
  createdAt: createdAt(),
});

export const svSourceLicenses = pgTable("sv_source_licenses", {
  id: uuid("id").primaryKey().defaultRandom(),
  sourceKey: text("source_key").notNull().unique(),
  displayName: text("display_name").notNull(),
  licenseName: text("license_name"),
  commercialUse: text("commercial_use").notNull().default("unknown"),
  attributionRequired: boolean("attribution_required").notNull().default(true),
  termsUrl: text("terms_url"),
  risk: text("risk").notNull().default("R3"),
  lastVerifiedAt: date("last_verified_at"),
  reviewer: text("reviewer"),
  createdAt: createdAt(),
});

export const svDataProvenance = pgTable(
  "sv_data_provenance",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    siteId: uuid("site_id"),
    providerId: text("provider_id")
      .notNull()
      .references(() => svDataProviders.id),
    sourceLicenseId: uuid("source_license_id").references(() => svSourceLicenses.id),
    subjectTable: text("subject_table").notNull(),
    subjectId: uuid("subject_id").notNull(),
    method: text("method").notNull(),
    freeTier: text("free_tier").notNull(),
    precision: text("precision").notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
    dataAsOf: timestamp("data_as_of", { withTimezone: true }),
    notes: text("notes")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    retentionUntil: timestamp("retention_until", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("sv_data_provenance_subject_idx").on(t.workspaceId, t.subjectTable, t.subjectId)],
);

export const svScoreConfigs = pgTable(
  "sv_score_configs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    scoreKey: text("score_key").notNull(),
    version: integer("version").notNull(),
    status: text("status").notNull().default("draft"),
    weights: jsonb("weights").notNull(),
    formulaNote: text("formula_note").notNull(),
    provisional: boolean("provisional").notNull().default(true),
    createdAt: createdAt(),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
  },
  (t) => [unique().on(t.scoreKey, t.version)],
);

export const svProviderPolicies = pgTable(
  "sv_provider_policies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    category: text("category").notNull(),
    triggerKey: text("trigger_key").notNull(),
    threshold: numeric("threshold", { precision: 18, scale: 4 }),
    unit: text("unit"),
    provisional: boolean("provisional").notNull().default(true),
    setBy: text("set_by").notNull().default("unset"),
    notifyOnly: boolean("notify_only").notNull().default(true),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique().on(t.category, t.triggerKey)],
);

export const svTrgNotices = pgTable(
  "sv_trg_notices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    triggerKey: text("trigger_key").notNull(),
    category: text("category"),
    observed: numeric("observed", { precision: 18, scale: 4 }).notNull(),
    threshold: numeric("threshold", { precision: 18, scale: 4 }).notNull(),
    unit: text("unit").notNull(),
    provisional: boolean("provisional").notNull(),
    setBy: text("set_by").notNull(),
    noticeDate: date("notice_date").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
  },
  (t) => [index("sv_trg_notices_ws_idx").on(t.workspaceId, t.createdAt)],
);

export const svAuditRuns = pgTable(
  "sv_audit_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    siteId: uuid("site_id").notNull(),
    status: text("status").notNull().default("queued"),
    requestedBy: uuid("requested_by").references(() => users.id),
    pagesFound: integer("pages_found").notNull().default(0),
    failureCode: text("failure_code"),
    idempotencyKey: text("idempotency_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    cancelRequestedAt: timestamp("cancel_requested_at", { withTimezone: true }),
  },
  (t) => [index("sv_audit_runs_site_idx").on(t.siteId, t.createdAt)],
);

export const svAuditFindings = pgTable(
  "sv_audit_findings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    runId: uuid("run_id").notNull(),
    url: text("url").notNull(),
    source: text("source").notNull(),
    code: text("code").notNull(),
    detail: text("detail"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sv_audit_findings_run_idx").on(t.runId, t.createdAt)],
);

export const svAuditRetentionMarks = pgTable(
  "sv_audit_retention_marks",
  {
    runId: uuid("run_id").primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    markedAt: timestamp("marked_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sv_audit_retention_marks_ws_idx").on(t.workspaceId, t.markedAt)],
);

export const svGooglePending = pgTable(
  "sv_google_pending",
  {
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    siteId: uuid("site_id").notNull(),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => users.id),
    sessionId: uuid("session_id").notNull(),
    provider: text("provider").notNull(),
    stateDigest: text("state_digest").notNull(),
    sealedVerifier: text("sealed_verifier").notNull(),
    createdAt: createdAt(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.stateDigest] }),
    foreignKey({
      columns: [t.siteId, t.workspaceId],
      foreignColumns: [svSites.id, svSites.workspaceId],
    }),
  ],
);

export const svGoogleConnections = pgTable(
  "sv_google_connections",
  {
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    siteId: uuid("site_id").notNull(),
    provider: text("provider").notNull(),
    propertyRef: text("property_ref").notNull(),
    origin: text("origin").notNull(),
    hostFilter: text("host_filter").notNull(),
    sealedGrant: text("sealed_grant").notNull(),
    revision: integer("revision").notNull().default(1),
    status: text("status").notNull().default("connected"),
    changedBy: uuid("changed_by")
      .notNull()
      .references(() => users.id),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.siteId, t.provider] }),
    foreignKey({
      columns: [t.siteId, t.workspaceId],
      foreignColumns: [svSites.id, svSites.workspaceId],
    }),
  ],
);

export const svGoogleSelectionDrafts = pgTable(
  "sv_google_selection_drafts",
  {
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    siteId: uuid("site_id").notNull(),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => users.id),
    sessionId: uuid("session_id").notNull(),
    provider: text("provider").notNull(),
    handleDigest: text("handle_digest").notNull(),
    sealedGrant: text("sealed_grant").notNull(),
    sealedTicket: text("sealed_ticket").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.handleDigest] }),
    foreignKey({
      columns: [t.siteId, t.workspaceId],
      foreignColumns: [svSites.id, svSites.workspaceId],
    }),
  ],
);

export const svGoogleDailyReports = pgTable(
  "sv_google_daily_reports",
  {
    workspaceId: uuid("workspace_id").notNull(),
    siteId: uuid("site_id").notNull(),
    provider: text("provider").notNull(),
    connectionRevision: integer("connection_revision").notNull(),
    reportDay: date("report_day").notNull(),
    sourceTimezone: text("source_timezone").notNull(),
    sourceProperty: text("source_property").notNull(),
    siteOrigin: text("site_origin").notNull(),
    siteHost: text("site_host").notNull(),
    filterKind: text("filter_kind").notNull(),
    clicks: bigint("clicks", { mode: "number" }),
    sessions: bigint("sessions", { mode: "number" }),
    keyEvents: doublePrecision("key_events"),
    quality: text("quality").notNull(),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    primaryKey({
      columns: [t.workspaceId, t.siteId, t.provider, t.connectionRevision, t.reportDay],
    }),
    foreignKey({
      columns: [t.workspaceId, t.siteId, t.provider],
      foreignColumns: [
        svGoogleConnections.workspaceId,
        svGoogleConnections.siteId,
        svGoogleConnections.provider,
      ],
    }),
  ],
);

export const SCHEMA_TABLES = {
  users,
  oauth_accounts: oauthAccounts,
  sessions,
  email_tokens: emailTokens,
  user_mfa: userMfa,
  mfa_recovery_codes: mfaRecoveryCodes,
  mfa_pending_logins: mfaPendingLogins,
  workspaces,
  memberships,
  credit_reservations: creditReservations,
  credit_ledger: creditLedger,
  audit_log: auditLog,
  feature_flags: featureFlags,
  rate_limits: rateLimits,
  auth_throttle: authThrottle,
  staff_members: staffMembers,
  sv_sites: svSites,
  sv_google_pending: svGooglePending,
  sv_google_connections: svGoogleConnections,
  sv_google_daily_reports: svGoogleDailyReports,
  sv_google_selection_drafts: svGoogleSelectionDrafts,
  free_tool_runs: freeToolRuns,
  sv_site_verifications: svSiteVerifications,
  sv_data_providers: svDataProviders,
  sv_plan_limits: svPlanLimits,
  sv_provider_bindings: svProviderBindings,
  sv_provider_usage: svProviderUsage,
  ai_tracking_runs: aiTrackingRuns,
  ai_check_results: aiCheckResults,
  engine_call_log: engineCallLog,
  ai_prompts: aiPrompts,
  ai_tracking_results: aiTrackingResults,
  tracked_keywords: trackedKeywords,
  keyword_ranks: keywordRanks,
  reports: reports,
  sv_source_licenses: svSourceLicenses,
  sv_data_provenance: svDataProvenance,
  sv_score_configs: svScoreConfigs,
  sv_provider_policies: svProviderPolicies,
  sv_trg_notices: svTrgNotices,
  sv_audit_runs: svAuditRuns,
  sv_audit_findings: svAuditFindings,
  sv_audit_retention_marks: svAuditRetentionMarks,
} as const;
