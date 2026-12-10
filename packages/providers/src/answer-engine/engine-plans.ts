// Item 4 (overnight 2026-12-10): which answer engines each plan tracks, kept as data, plus the resolver
// that turns that list into engines the weekly tracking runner can call. Code only and fully off:
// nothing here makes a call, reads a key or reads the environment. An engine with no adapter is
// SKIPPED and reported, never faked and never guessed at.
//
// Source of the lists: delegated owner decision relayed by Main on 2026-12-10 00:08 (recorded so the
// owner can override it): Basic none; Pro 3 engines (OpenAI, Gemini, Perplexity); Agency those three plus
// Claude and Google AI Overviews. The list lives here as data so a change is a one-line edit with a test,
// not a code change. The counts must equal the quota table (packages/config/ai-quota.defaults.json);
// a test enforces that.
//
// What the engine comparison (docs/architecture/ai-engine-comparison-2026-12-09.md) says that bears on this:
// - It does NOT rank engines for Pro. It says to start with OpenAI and add another only when it brings a
//   real difference, so the delegated list stands; the doc gives no better-founded ranking.
// - Perplexity: inline citations are UNVERIFIED and its agent API is a router, so the internal record must
//   name the real model behind a call.
// - Gemini: the free search quota must not be used for customer prompts.
// - Google AI Overviews: the doc found no official API for it. It stays "no_official_api" until one is
//   verified, so no adapter is written for it.

export type EngineId = "openai" | "gemini" | "perplexity" | "claude" | "google_ai_overviews";

export type AdapterStatus =
  /** An adapter exists in code (still behind every guard and the live switch). */
  | "available"
  /** An official API exists per the comparison doc, but no adapter is written yet. */
  | "planned"
  /** No official API was verified. Never build a scraper for it without an owner decision. */
  | "no_official_api";

export interface EngineEntry {
  status: AdapterStatus;
  /** Internal only. Never shown to customers (owner decision 2026-12-09). */
  note: string;
}

export interface EnginePlanConfig {
  engines: Readonly<Record<EngineId, EngineEntry>>;
  /** Engine ids per plan, in the order they run. A plan missing here tracks nothing. */
  plans: Readonly<Record<string, readonly EngineId[]>>;
}

export const ENGINE_PLAN_CONFIG: EnginePlanConfig = {
  engines: {
    openai: {
      status: "available",
      note: "Responses API with web search; adapter exists (openai-engine.ts)",
    },
    gemini: {
      status: "planned",
      note: "Grounding with Google Search; paid quota only, never the free quota",
    },
    perplexity: {
      status: "planned",
      note: "Inline citations UNVERIFIED; name the real routed model in the log",
    },
    claude: { status: "planned", note: "Messages API web search tool; max_uses caps searches" },
    google_ai_overviews: {
      status: "no_official_api",
      note: "No official API verified (comparison doc)",
    },
  },
  plans: {
    basic: [],
    pro: ["openai", "gemini", "perplexity"],
    agency: ["openai", "gemini", "perplexity", "claude", "google_ai_overviews"],
  },
};

/** Engine ids for a plan. An unknown plan tracks nothing (deny by default). */
export function enginesForPlan(
  plan: string,
  config: EnginePlanConfig = ENGINE_PLAN_CONFIG,
): EngineId[] {
  if (!Object.hasOwn(config.plans, plan)) return [];
  return [...(config.plans[plan] ?? [])];
}

export interface PlanEngineResolution<T> {
  /** Engines to run, in plan order. */
  engines: T[];
  /** Plan engines skipped, with the reason. */
  skipped: { id: EngineId; reason: AdapterStatus | "no_factory" | "factory_declined" }[];
}

/**
 * Builds the runnable engine list for a plan. `factories` maps an engine id to a function that returns
 * the guarded engine, or null when it is not configured. Only an engine whose status is "available" AND
 * that has a factory is built. The caller passes no factories until the live switch is on, so with the
 * default wiring every plan resolves to an empty list.
 */
export function resolvePlanEngines<T>(
  plan: string,
  factories: Readonly<Partial<Record<EngineId, () => T | null>>>,
  config: EnginePlanConfig = ENGINE_PLAN_CONFIG,
): PlanEngineResolution<T> {
  const out: PlanEngineResolution<T> = { engines: [], skipped: [] };
  for (const id of enginesForPlan(plan, config)) {
    const status = config.engines[id].status;
    if (status !== "available") {
      out.skipped.push({ id, reason: status });
      continue;
    }
    const factory = factories[id];
    if (factory === undefined) {
      out.skipped.push({ id, reason: "no_factory" });
      continue;
    }
    const engine = factory();
    if (engine === null) out.skipped.push({ id, reason: "factory_declined" });
    else out.engines.push(engine);
  }
  return out;
}

/** Problems in a config: unknown engine ids, repeats inside a plan. Empty means valid. */
export function enginePlanProblems(config: EnginePlanConfig = ENGINE_PLAN_CONFIG): string[] {
  const problems: string[] = [];
  for (const [plan, ids] of Object.entries(config.plans)) {
    const seen = new Set<string>();
    for (const id of ids) {
      if (!Object.hasOwn(config.engines, id)) problems.push(`${plan}: unknown engine ${id}`);
      if (seen.has(id)) problems.push(`${plan}: repeated engine ${id}`);
      seen.add(id);
    }
  }
  return problems;
}
