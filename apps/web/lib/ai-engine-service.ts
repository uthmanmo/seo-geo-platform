// ADR-016 slice A: the real answer-engine factory, still off. It builds the official-API engine inside
// Rasad, wrapped by the spend guard. Nothing here runs while AI_VISIBILITY_LIVE_ENABLED is not "true":
// runAiCheck answers not_live before it asks for an engine. Settings are read from the environment at
// call time (never cached), so the kill switch, a rotated key or a changed cap apply to the next call.
// The key is read per call from a deploy secret and is never stored, logged or put in an error.
import {
  GuardedAnswerEngine,
  OpenAiAnswerEngine,
  ProviderError,
  isAiVisibilityLiveEnabled,
  readAiEngineConfig,
  type AnswerEngineProvider,
  type CostClass,
  type EngineCallRecord,
  type HttpTransport,
  type SpendHooks,
} from "@seo-geo/providers";
import type pg from "pg";
import { getPool } from "./db-pool";
import { createFetchTransport } from "./fetch-transport";

export interface EngineFactoryDeps {
  env?: Readonly<Record<string, string | undefined>>;
  pool?: pg.Pool;
  transport?: HttpTransport;
}

/** Process-wide estimate of calls in flight, so parallel checks cannot all pass the cap together. */
const inFlight = { usd: 0 };

export function createSpendHooks(pool: pg.Pool): SpendHooks {
  return {
    async spentThisMonthUsd() {
      const res = await pool.query<{ spent: string }>("select engine_spend_this_month() as spent");
      return Number(res.rows[0]?.spent ?? Number.NaN);
    },
    async record(e: EngineCallRecord) {
      try {
        await pool.query(
          `insert into engine_call_log (cost_class, samples_requested, samples_returned, est_usd, measured_usd,
             input_tokens, output_tokens, search_calls, outcome, error_code)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [
            e.costClass,
            e.samplesRequested,
            e.samplesReturned,
            e.estUsd,
            e.measuredUsd,
            e.inputTokens,
            e.outputTokens,
            e.searchCalls,
            e.outcome,
            e.errorCode,
          ],
        );
      } catch {
        // The log failing must not hide the answer, but the next call's cap read would be low.
        // Fixed message only: no database text.
        console.error("engine_call_log: write failed");
      }
    },
  };
}

/** The engine for a cost class. Throws NOT_CONFIGURED when the settings are not complete or the kill switch is on. */
export function createEngineFor(
  deps: EngineFactoryDeps = {},
): (cls: CostClass) => AnswerEngineProvider {
  return (cls) => {
    const env = deps.env ?? process.env;
    const cfg = readAiEngineConfig(env);
    if (!cfg.ok) throw new ProviderError("NOT_CONFIGURED", "answer_engine");
    const c = cfg.config;
    const inner = new OpenAiAnswerEngine({
      baseUrl: c.baseUrl,
      model: c.models[cls],
      costClass: cls,
      estUsdPerSample: c.estUsdPerSample[cls],
      transport: deps.transport ?? createFetchTransport(),
      apiKey: () => {
        const k = (deps.env ?? process.env).AI_ENGINE_API_KEY;
        return k === undefined || k === "" ? undefined : k;
      },
      liveEnabled: () => isAiVisibilityLiveEnabled(deps.env ?? process.env),
      maxOutputTokens: c.maxOutputTokens,
    });
    return new GuardedAnswerEngine({
      inner,
      hooks: createSpendHooks(deps.pool ?? getPool()),
      monthlyUsdCap: c.monthlyUsdCap,
      estUsdPerSample: c.estUsdPerSample[cls],
      rates: c.rates,
      killed: () => (deps.env ?? process.env).AI_ENGINE_KILL_SWITCH === "true",
      liveEnabled: () => isAiVisibilityLiveEnabled(deps.env ?? process.env),
      inFlight,
    });
  };
}
