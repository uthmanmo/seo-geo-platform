// ADR-016 slice A: wraps a real answer engine with the spend guard and the cost log.
// Before every call: the kill switch, the live switch and the key are checked, then the monthly spend
// cap (spent so far this month plus calls still in flight plus this call's estimate must fit). After
// every call, ok or failed, one row is recorded with the measured cost, so the profit guard can compare
// real cost with the assumed numbers. A failed call is recorded at its estimate (conservative).
// Limit: the spend read and the write are separate steps, so calls at the very same moment can pass
// together; the in-flight counter bounds that inside one process. It is a guard rail, not a lock.
import { ProviderError } from "../search-data/errors.ts";
import type { Capabilities, HealthStatus, ProviderResult, Usage } from "../search-data/types.ts";
import type { AiEngineRates } from "./engine-config.ts";
import type { AnswerEngineProvider, AnswerRequest, AnswerSample, CostClass } from "./types.ts";

export interface EngineCallRecord {
  costClass: CostClass;
  samplesRequested: number;
  samplesReturned: number;
  estUsd: number;
  /** Computed from tokens and searches with the configured rates, or null when no rates are set. */
  measuredUsd: number | null;
  inputTokens: number;
  outputTokens: number;
  searchCalls: number;
  outcome: "ok" | "partial" | "failed";
  errorCode: string | null;
}

export interface SpendHooks {
  /** USD already spent on real calls this UTC month, all workspaces. */
  spentThisMonthUsd(): Promise<number>;
  record(entry: EngineCallRecord): Promise<void>;
}

export interface GuardedEngineOptions {
  inner: AnswerEngineProvider;
  hooks: SpendHooks;
  monthlyUsdCap: number;
  estUsdPerSample: number;
  rates: AiEngineRates | null;
  /** Read per call, so flipping the switch takes effect at once. */
  killed: () => boolean;
  liveEnabled: () => boolean;
  /** Estimated USD of calls started and not finished, shared by all guards of the process. */
  inFlight: { usd: number };
}

export function measuredUsd(
  samples: readonly AnswerSample[],
  rates: AiEngineRates | null,
): number | null {
  if (rates === null) return null;
  let input = 0;
  let output = 0;
  let searches = 0;
  for (const s of samples) {
    input += s.usageTokens.input;
    output += s.usageTokens.output;
    searches += s.searchCalls;
  }
  return (
    (input / 1e6) * rates.inputPerMTok +
    (output / 1e6) * rates.outputPerMTok +
    (searches / 1000) * rates.per1kSearches
  );
}

export class GuardedAnswerEngine implements AnswerEngineProvider {
  readonly id: string;
  readonly category = "answer_engine" as const;
  readonly costClass: CostClass;

  constructor(private readonly o: GuardedEngineOptions) {
    if (!Number.isFinite(o.monthlyUsdCap) || o.monthlyUsdCap <= 0) throw new RangeError("cap");
    if (!Number.isFinite(o.estUsdPerSample) || o.estUsdPerSample <= 0) throw new RangeError("est");
    this.id = o.inner.id;
    this.costClass = o.inner.costClass;
  }

  capabilities(): Capabilities {
    return this.o.inner.capabilities();
  }

  health(): Promise<HealthStatus> {
    if (this.o.killed()) return Promise.resolve({ ok: false, reason: "NOT_CONFIGURED" });
    return this.o.inner.health();
  }

  estimateCost(req: AnswerRequest): Usage {
    return this.o.inner.estimateCost(req);
  }

  async exec(req: AnswerRequest): Promise<ProviderResult<AnswerSample[]>> {
    if (this.o.killed() || !this.o.liveEnabled())
      throw new ProviderError("NOT_CONFIGURED", this.id);
    const est = this.o.estUsdPerSample * req.samples;
    const spent = await this.o.hooks.spentThisMonthUsd();
    if (!Number.isFinite(spent) || spent + this.o.inFlight.usd + est > this.o.monthlyUsdCap) {
      throw new ProviderError("BUDGET_EXCEEDED", this.id);
    }
    this.o.inFlight.usd += est;
    try {
      let result: ProviderResult<AnswerSample[]>;
      try {
        result = await this.o.inner.exec(req);
      } catch (error) {
        const code = error instanceof ProviderError ? error.code : "UPSTREAM_ERROR";
        // NOT_CONFIGURED means nothing was sent: nothing to charge to the cap.
        await this.o.hooks.record({
          costClass: this.costClass,
          samplesRequested: req.samples,
          samplesReturned: 0,
          estUsd: code === "NOT_CONFIGURED" ? 0 : est,
          measuredUsd: null,
          inputTokens: 0,
          outputTokens: 0,
          searchCalls: 0,
          outcome: "failed",
          errorCode: code,
        });
        throw error;
      }
      const samples = result.data;
      const returned = samples.length;
      await this.o.hooks.record({
        costClass: this.costClass,
        samplesRequested: req.samples,
        samplesReturned: returned,
        estUsd: est,
        measuredUsd: measuredUsd(samples, this.o.rates),
        inputTokens: samples.reduce((n, s) => n + s.usageTokens.input, 0),
        outputTokens: samples.reduce((n, s) => n + s.usageTokens.output, 0),
        searchCalls: samples.reduce((n, s) => n + s.searchCalls, 0),
        outcome: returned < req.samples ? "partial" : "ok",
        errorCode: null,
      });
      return result;
    } finally {
      this.o.inFlight.usd = Math.max(0, this.o.inFlight.usd - est);
    }
  }
}
