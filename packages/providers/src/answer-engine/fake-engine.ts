// ADR-016 slice 1: a deterministic answer engine for tests and local runs. No network, no key,
// no clock: every sample comes from a script given by the caller.

import { ProviderError } from "../search-data/errors.ts";
import type { Capabilities, HealthStatus, ProviderResult, Usage } from "../search-data/types.ts";
import type { AnswerEngineProvider, AnswerRequest, AnswerSample, CostClass } from "./types.ts";

export interface ScriptedSample {
  text: string;
  citations?: AnswerSample["citations"];
  sources?: string[];
  searchCalls?: number;
  usageTokens?: { input: number; output: number };
}

export interface FakeAnswerEngineOptions {
  id?: string;
  costClass?: CostClass;
  /** Samples handed out in order, repeating from the start when the script runs out. */
  script: readonly ScriptedSample[];
  /** Estimated cost of one sample, USD, for the registry's budget gates. */
  estUsdPerSample?: number;
  /** When set, exec throws this error code instead of answering. */
  failWith?: "UPSTREAM_ERROR" | "RATE_LIMITED" | "QUOTA_EXHAUSTED";
  now?: () => Date;
}

export class FakeAnswerEngine implements AnswerEngineProvider {
  readonly id: string;
  readonly category = "answer_engine" as const;
  readonly costClass: CostClass;
  /** Number of exec calls, so tests can prove nothing ran. */
  calls = 0;
  private cursor = 0;

  constructor(private readonly opts: FakeAnswerEngineOptions) {
    if (opts.script.length === 0) throw new Error("script must not be empty");
    this.id = opts.id ?? "fake_answer_engine";
    this.costClass = opts.costClass ?? "standard";
  }

  capabilities(): Capabilities {
    return {
      engine: ["fake"],
      returnsCitations: true,
      liveSearch: false,
      maxSearchesPerSample: 1,
    };
  }

  health(): Promise<HealthStatus> {
    return Promise.resolve({ ok: true });
  }

  estimateCost(req: AnswerRequest): Usage {
    return {
      units: req.samples,
      unit: "sample",
      estCostUsd: (this.opts.estUsdPerSample ?? 0) * req.samples,
    };
  }

  exec(req: AnswerRequest): Promise<ProviderResult<AnswerSample[]>> {
    this.calls += 1;
    if (this.opts.failWith !== undefined) {
      return Promise.reject(new ProviderError(this.opts.failWith, this.id));
    }
    if (!Number.isInteger(req.samples) || req.samples < 1 || req.samples > 3) {
      return Promise.reject(new ProviderError("UNSUPPORTED_CAPABILITY", this.id));
    }
    const samples: AnswerSample[] = [];
    for (let i = 0; i < req.samples; i += 1) {
      const s = this.opts.script[this.cursor % this.opts.script.length];
      this.cursor += 1;
      if (s === undefined) continue;
      const searchCalls = s.searchCalls ?? 1;
      samples.push({
        text: s.text,
        citations: s.citations ?? [],
        sources: s.sources ?? [],
        searchCalls,
        overSearchCap: searchCalls > req.maxSearchesPerSample,
        usageTokens: s.usageTokens ?? { input: 0, output: 0 },
        model: "fake-model",
      });
    }
    const fetchedAt = (this.opts.now?.() ?? new Date(0)).toISOString();
    return Promise.resolve({
      data: samples,
      provenance: {
        providerId: this.id,
        method: "self_hosted",
        fetchedAt,
        freeTier: "F0",
        precision: "proxy",
        notes: ["fake engine: scripted answers, no network"],
      },
      usage: { units: samples.length, unit: "sample", estCostUsd: 0 },
    });
  }
}
