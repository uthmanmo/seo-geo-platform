import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Scheduled AI tracking quota per plan (owner decision 2026-12-09 12:10). Numbers live in ai-quota.defaults.json. */
export interface AiQuotaLimits {
  /** Distinct tracked prompts allowed in a period. 0 means the plan has no scheduled tracking. */
  prompts: number;
  /** Distinct engines allowed in a period. */
  engines: number;
  /**
   * Most manual AI checks per calendar month (owner 2026-12-09 12:53: Agency 400, to guarantee profit).
   * null means no cap beyond credits. 0 means the plan has no AI checks.
   */
  checks: number | null;
}

export interface AiQuotaConfig {
  plans: Readonly<Record<string, AiQuotaLimits>>;
}

type Env = Record<string, string | undefined>;

function loadDefaults(): AiQuotaConfig {
  const path = join(dirname(fileURLToPath(import.meta.url)), "ai-quota.defaults.json");
  return JSON.parse(readFileSync(path).toString()) as AiQuotaConfig;
}

function nonNegativeInt(env: Env, key: string, fallback: number): number {
  const raw = env[key];
  if (raw === undefined || raw === "") return fallback;
  if (!/^\d+$/.test(raw)) throw new Error(`invalid ${key}`);
  const n = Number(raw);
  if (!Number.isSafeInteger(n)) throw new Error(`invalid ${key}`);
  return n;
}

function checksLimit(env: Env, key: string, fallback: number | null): number | null {
  const raw = env[key];
  if (raw === undefined || raw === "") return fallback;
  if (raw === "none") return null;
  return nonNegativeInt(env, key, 0);
}

/** Defaults, with `AI_QUOTA_<PLAN>_PROMPTS`, `_ENGINES` and `_CHECKS` ("none" for no cap) overrides. Invalid values throw. */
export function readAiQuotaConfig(env: Env = process.env): AiQuotaConfig {
  const plans: Record<string, AiQuotaLimits> = {};
  for (const [plan, d] of Object.entries(loadDefaults().plans)) {
    const up = plan.toUpperCase();
    const prompts = nonNegativeInt(env, `AI_QUOTA_${up}_PROMPTS`, d.prompts);
    const engines = nonNegativeInt(env, `AI_QUOTA_${up}_ENGINES`, d.engines);
    if ((prompts === 0) !== (engines === 0)) throw new Error(`invalid quota for ${plan}`);
    const checks = checksLimit(env, `AI_QUOTA_${up}_CHECKS`, d.checks);
    plans[plan] = { prompts, engines, checks };
  }
  return { plans };
}
