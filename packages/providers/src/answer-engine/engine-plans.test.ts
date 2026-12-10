import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  ENGINE_PLAN_CONFIG,
  enginePlanProblems,
  enginesForPlan,
  resolvePlanEngines,
  type EnginePlanConfig,
} from "./engine-plans.ts";

const here = dirname(fileURLToPath(import.meta.url));
const quota = JSON.parse(
  readFileSync(join(here, "../../../config/ai-quota.defaults.json")).toString(),
) as { plans: Record<string, { engines: number }> };

describe("engine lists per plan (delegated owner decision 2026-12-10)", () => {
  it("Basic none, Pro three, Agency those three plus Claude and Google AI Overviews", () => {
    expect(enginesForPlan("basic")).toEqual([]);
    expect(enginesForPlan("pro")).toEqual(["openai", "gemini", "perplexity"]);
    expect(enginesForPlan("agency")).toEqual([
      "openai",
      "gemini",
      "perplexity",
      "claude",
      "google_ai_overviews",
    ]);
  });
  it("the counts equal the quota table, so the two cannot drift", () => {
    for (const [plan, limits] of Object.entries(quota.plans)) {
      expect(enginesForPlan(plan).length, plan).toBe(limits.engines);
    }
  });
  it("the shipped config is valid", () => {
    expect(enginePlanProblems()).toEqual([]);
  });
  it("an unknown plan, a prototype name or an empty name tracks nothing", () => {
    for (const plan of ["", "free", "PRO", "__proto__", "constructor", "toString", "pro "]) {
      expect(enginesForPlan(plan), plan).toEqual([]);
    }
  });
  it("returns a copy, so a caller cannot change the config", () => {
    enginesForPlan("pro").push("claude");
    expect(enginesForPlan("pro")).toHaveLength(3);
  });
});

describe("enginePlanProblems", () => {
  it("flags an unknown id and a repeat", () => {
    const bad = {
      engines: ENGINE_PLAN_CONFIG.engines,
      plans: { pro: ["openai", "openai", "nope"] },
    } as unknown as EnginePlanConfig;
    expect(enginePlanProblems(bad)).toEqual([
      "pro: repeated engine openai",
      "pro: unknown engine nope",
    ]);
  });
});

describe("resolvePlanEngines: fully off by default", () => {
  it("with no factories every plan resolves to no engines and says why", () => {
    for (const plan of ["basic", "pro", "agency"]) {
      expect(resolvePlanEngines(plan, {}).engines).toEqual([]);
    }
    const pro = resolvePlanEngines("pro", {});
    expect(pro.skipped).toEqual([
      { id: "openai", reason: "no_factory" },
      { id: "gemini", reason: "planned" },
      { id: "perplexity", reason: "planned" },
    ]);
  });
  it("never calls a factory for a planned engine or one with no official API", () => {
    let calls = 0;
    const count = () => {
      calls += 1;
      return "engine";
    };
    const r = resolvePlanEngines("agency", {
      gemini: count,
      perplexity: count,
      claude: count,
      google_ai_overviews: count,
    });
    expect(calls).toBe(0);
    expect(r.engines).toEqual([]);
    expect(r.skipped.find((s) => s.id === "google_ai_overviews")?.reason).toBe("no_official_api");
  });
  it("builds only the available engine, and only when its factory gives one", () => {
    expect(resolvePlanEngines("pro", { openai: () => "openai-engine" }).engines).toEqual([
      "openai-engine",
    ]);
    const declined = resolvePlanEngines("pro", { openai: () => null });
    expect(declined.engines).toEqual([]);
    expect(declined.skipped[0]).toEqual({ id: "openai", reason: "factory_declined" });
  });
  it("Basic never builds an engine even when a factory exists", () => {
    let calls = 0;
    const r = resolvePlanEngines("basic", {
      openai: () => {
        calls += 1;
        return "x";
      },
    });
    expect(calls).toBe(0);
    expect(r.engines).toEqual([]);
  });
});
