// ADR-016 slice 1: AI answer-engine types. Types and a fake only: no real provider, no network call,
// no key. The customer UI never shows the engine, model or method (owner decision 2026-12-09);
// these fields are for routing, cost class and internal provenance.

import type { Provider } from "../search-data/types.ts";

/** One prompt asked of one engine. */
export interface AnswerRequest {
  /** The user's tracked prompt, unchanged. */
  prompt: string;
  lang: string;
  /** ISO 3166-1 alpha-2. */
  country?: string;
  /** 1 for a scheduled tracked run, 3 for a manual Check (owner decisions 2026-12-08 and 2026-12-09). */
  samples: number;
  /** Product rule: one web search per sample. */
  maxSearchesPerSample: 1;
}

export interface AnswerCitation {
  url: string;
  title?: string;
  start?: number;
  end?: number;
}

export interface AnswerSample {
  text: string;
  /** Cited in the answer text. */
  citations: AnswerCitation[];
  /** Every URL the engine consulted, when the API returns them. */
  sources: string[];
  /** Counted from the response, never trusted from the request. */
  searchCalls: number;
  /** True when searchCalls is above the product cap. The sample is still returned and still billed at the table price. */
  overSearchCap: boolean;
  usageTokens: { input: number; output: number };
  /** The model the API reports it used. Internal only. */
  model: string;
}

export type CostClass = "standard" | "premium";

/** An answer engine. exec returns one AnswerSample per requested sample. */
export interface AnswerEngineProvider extends Provider<AnswerRequest, AnswerSample[]> {
  readonly category: "answer_engine";
  /** Set from measured cost (see pricing.ts), held in the binding config, not in code for real engines. */
  readonly costClass: CostClass;
}
