// ADR-016 slice A: reads the real-engine settings from the environment. Pure and strict: anything
// missing or malformed gives `ok: false`, and the caller then treats the engine as not configured.
// Nothing here has a default for a host, a model, a key or a spend cap (deny by default). The
// price inputs are optional: without them real cost cannot be computed and the cap uses the estimate.
import type { CostClass } from "./types.ts";

export interface AiEngineRates {
  /** USD per million input tokens. */
  inputPerMTok: number;
  /** USD per million output tokens. */
  outputPerMTok: number;
  /** USD per thousand web searches. */
  per1kSearches: number;
}

export interface AiEngineConfig {
  baseUrl: string;
  models: Record<CostClass, string>;
  /** Estimated USD per sample, used before a call and when no rates are set. */
  estUsdPerSample: Record<CostClass, number>;
  monthlyUsdCap: number;
  rates: AiEngineRates | null;
  maxOutputTokens: number;
}

export type AiEngineConfigResult =
  | { ok: true; config: AiEngineConfig }
  | { ok: false; reason: "kill_switch" | "incomplete" | "invalid" };

const positive = (v: string | undefined): number | null => {
  if (v === undefined || !/^\d+(\.\d+)?$/.test(v)) return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** `AI_ENGINE_KILL_SWITCH=true` stops every real call at once. Any other value leaves it off. */
export function readAiEngineConfig(
  env: Readonly<Record<string, string | undefined>>,
): AiEngineConfigResult {
  if (env.AI_ENGINE_KILL_SWITCH === "true") return { ok: false, reason: "kill_switch" };
  const baseUrl = env.AI_ENGINE_BASE_URL?.trim() ?? "";
  const standard = env.AI_ENGINE_MODEL_STANDARD?.trim() ?? "";
  const premium = env.AI_ENGINE_MODEL_PREMIUM?.trim() ?? "";
  const cap = positive(env.AI_ENGINE_MONTHLY_USD_CAP);
  const estStandard = positive(env.AI_ENGINE_EST_USD_PER_SAMPLE_STANDARD);
  const estPremium = positive(env.AI_ENGINE_EST_USD_PER_SAMPLE_PREMIUM);
  if (
    baseUrl === "" ||
    standard === "" ||
    premium === "" ||
    cap === null ||
    estStandard === null ||
    estPremium === null
  ) {
    return { ok: false, reason: "incomplete" };
  }
  if (!baseUrl.startsWith("https://")) return { ok: false, reason: "invalid" };
  const inP = positive(env.AI_ENGINE_USD_PER_MTOK_IN);
  const outP = positive(env.AI_ENGINE_USD_PER_MTOK_OUT);
  const search = positive(env.AI_ENGINE_USD_PER_1K_SEARCHES);
  const maxOut = positive(env.AI_ENGINE_MAX_OUTPUT_TOKENS);
  return {
    ok: true,
    config: {
      baseUrl,
      models: { standard, premium },
      estUsdPerSample: { standard: estStandard, premium: estPremium },
      monthlyUsdCap: cap,
      rates:
        inP === null || outP === null || search === null
          ? null
          : { inputPerMTok: inP, outputPerMTok: outP, per1kSearches: search },
      maxOutputTokens: maxOut === null ? 700 : Math.min(Math.floor(maxOut), 4000),
    },
  };
}
