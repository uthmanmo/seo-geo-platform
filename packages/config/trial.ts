import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export interface TrialLimits {
  sites: number;
  members: number;
  auditPagesPerRun: number;
  fullAuditsPerTrial: number;
  geoPromptsPerRun: number;
  geoRunsPerDay: number;
  aiAssistRunsPerDay: number;
  reportsExport: number;
}

export interface TrialConfig {
  enabled: boolean;
  /** Decided length. Other fields are proposed defaults from trial.defaults.json. */
  lengthDays: number;
  requireCard: boolean;
  /** The credit amount is an API label. This module does not derive it. */
  includedCredits: "derived";
  limits: TrialLimits;
  graceDays: number;
}

type Env = Record<string, string | undefined>;

function loadDefaults(): TrialConfig {
  const path = join(dirname(fileURLToPath(import.meta.url)), "trial.defaults.json");
  return JSON.parse(readFileSync(path).toString()) as TrialConfig;
}

function intFrom(env: Env, key: string, fallback: number): number {
  const raw = env[key];
  if (raw === undefined || raw === "") return fallback;
  if (!/^\d+$/.test(raw)) throw new Error(`invalid ${key}`);
  return Number(raw);
}

function flagFrom(env: Env, key: string, fallback: boolean): boolean {
  const raw = env[key];
  if (raw === undefined || raw === "") return fallback;
  return raw === "true";
}

/** Reads trial settings. Credit balances stay on the API label, not here. */
export function readTrialConfig(env: Env = process.env): TrialConfig {
  const defaults = loadDefaults();
  return {
    enabled: flagFrom(env, "TRIAL_ENABLED", defaults.enabled),
    lengthDays: intFrom(env, "TRIAL_LENGTH_DAYS", defaults.lengthDays),
    requireCard: flagFrom(env, "TRIAL_REQUIRE_CARD", defaults.requireCard),
    includedCredits: "derived",
    limits: {
      sites: intFrom(env, "TRIAL_LIMIT_SITES", defaults.limits.sites),
      members: intFrom(env, "TRIAL_LIMIT_MEMBERS", defaults.limits.members),
      auditPagesPerRun: intFrom(env, "TRIAL_LIMIT_AUDIT_PAGES", defaults.limits.auditPagesPerRun),
      fullAuditsPerTrial: intFrom(env, "TRIAL_LIMIT_AUDITS", defaults.limits.fullAuditsPerTrial),
      geoPromptsPerRun: intFrom(env, "TRIAL_LIMIT_GEO_PROMPTS", defaults.limits.geoPromptsPerRun),
      geoRunsPerDay: intFrom(env, "TRIAL_LIMIT_GEO_RUNS_PER_DAY", defaults.limits.geoRunsPerDay),
      aiAssistRunsPerDay: intFrom(
        env,
        "TRIAL_LIMIT_AI_ASSISTS",
        defaults.limits.aiAssistRunsPerDay,
      ),
      reportsExport: intFrom(env, "TRIAL_LIMIT_REPORTS", defaults.limits.reportsExport),
    },
    graceDays: intFrom(env, "TRIAL_GRACE_DAYS", defaults.graceDays),
  };
}

/** Credits UI must print the API string. */
export function trialCreditLabel(apiLabel: string): string {
  return apiLabel;
}
