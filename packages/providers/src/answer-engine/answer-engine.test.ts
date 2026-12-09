import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { bindingConfigSchema } from "../search-data/config.ts";
import { ProviderError } from "../search-data/errors.ts";
import { createBreaker, ProviderRegistry, resolve } from "../search-data/registry.ts";
import type { ProviderResult } from "../search-data/types.ts";
import { FakeAnswerEngine } from "./fake-engine.ts";
import { isAiVisibilityLiveEnabled } from "./live-flag.ts";
import {
  AI_CREDIT_PRICES,
  classifyCostPerSample,
  creditsForRun,
  PREMIUM_MAX_USD_PER_SAMPLE,
  sampleCostUsd,
  SAMPLES_PER_RUN,
  STANDARD_MAX_USD_PER_SAMPLE,
} from "./pricing.ts";
import type { AnswerRequest, AnswerSample } from "./types.ts";

const req = (samples: number): AnswerRequest => ({
  prompt: "best store for dates in Jeddah",
  lang: "en",
  samples,
  maxSearchesPerSample: 1,
});

describe("cost class (owner decision 2026-12-09)", () => {
  it("uses the approved limits", () => {
    expect(STANDARD_MAX_USD_PER_SAMPLE).toBe(0.02);
    expect(PREMIUM_MAX_USD_PER_SAMPLE).toBe(0.035);
  });
  it("classifies at and around the boundaries", () => {
    expect(classifyCostPerSample(0)).toBe("standard");
    expect(classifyCostPerSample(0.02)).toBe("standard");
    expect(classifyCostPerSample(0.0200001)).toBe("premium");
    expect(classifyCostPerSample(0.035)).toBe("premium");
    expect(classifyCostPerSample(0.0350001)).toBe("not_sold");
  });
  it("rejects a bad cost", () => {
    expect(() => classifyCostPerSample(-1)).toThrow(RangeError);
    expect(() => classifyCostPerSample(Number.NaN)).toThrow(RangeError);
  });
  it("computes a sample cost from rates passed in", () => {
    // 3,000 in and 800 out at $1 and $5 per million, one search at $0.01.
    expect(
      sampleCostUsd({
        inputTokens: 3000,
        outputTokens: 800,
        inputUsdPerMillion: 1,
        outputUsdPerMillion: 5,
        searchCalls: 1,
        searchUsdPerCall: 0.01,
      }),
    ).toBeCloseTo(0.017, 9);
    expect(() =>
      sampleCostUsd({
        inputTokens: -1,
        outputTokens: 0,
        inputUsdPerMillion: 0,
        outputUsdPerMillion: 0,
        searchCalls: 0,
        searchUsdPerCall: 0,
      }),
    ).toThrow(RangeError);
  });
});

describe("credit prices (owner decisions 2026-12-08)", () => {
  it("Check 10 (premium 16), tracked run 5 (premium 8), 3 and 1 samples", () => {
    expect(AI_CREDIT_PRICES).toEqual({
      check: { standard: 10, premium: 16 },
      track: { standard: 5, premium: 8 },
    });
    expect(SAMPLES_PER_RUN).toEqual({ check: 3, track: 1 });
    expect(creditsForRun("check", "standard")).toBe(10);
    expect(creditsForRun("track", "premium")).toBe(8);
  });
  it("refuses a class that is not sold", () => {
    expect(() => creditsForRun("check", "not_sold")).toThrow(RangeError);
  });
});

describe("live flag", () => {
  it("is off unless the exact string true is set", () => {
    expect(isAiVisibilityLiveEnabled({})).toBe(false);
    expect(isAiVisibilityLiveEnabled({ AI_VISIBILITY_LIVE_ENABLED: "" })).toBe(false);
    expect(isAiVisibilityLiveEnabled({ AI_VISIBILITY_LIVE_ENABLED: "1" })).toBe(false);
    expect(isAiVisibilityLiveEnabled({ AI_VISIBILITY_LIVE_ENABLED: "TRUE" })).toBe(false);
    expect(isAiVisibilityLiveEnabled({ AI_VISIBILITY_LIVE_ENABLED: "true" })).toBe(true);
  });
});

describe("FakeAnswerEngine", () => {
  it("hands out scripted samples in order and repeats the script", async () => {
    const e = new FakeAnswerEngine({
      script: [{ text: "a" }, { text: "b", citations: [{ url: "https://example.test/x" }] }],
    });
    const r = await e.exec(req(3));
    expect(r.data.map((s) => s.text)).toEqual(["a", "b", "a"]);
    expect(r.data[1]?.citations).toEqual([{ url: "https://example.test/x" }]);
    expect(r.data.every((s) => s.model === "fake-model")).toBe(true);
    expect(r.usage).toEqual({ units: 3, unit: "sample", estCostUsd: 0 });
    expect(r.provenance.fetchedAt).toBe("1970-01-01T00:00:00.000Z");
  });
  it("counts searches and flags a sample above the cap", async () => {
    const e = new FakeAnswerEngine({ script: [{ text: "a", searchCalls: 2 }, { text: "b" }] });
    const r = await e.exec(req(2));
    expect(r.data.map((s) => [s.searchCalls, s.overSearchCap])).toEqual([
      [2, true],
      [1, false],
    ]);
  });
  it("accepts 1 to 3 samples only", async () => {
    const e = new FakeAnswerEngine({ script: [{ text: "a" }] });
    for (const n of [0, 4, 1.5]) {
      await expect(e.exec(req(n))).rejects.toMatchObject({ code: "UNSUPPORTED_CAPABILITY" });
    }
  });
  it("fails with a code and the id only", async () => {
    const e = new FakeAnswerEngine({ id: "f1", script: [{ text: "a" }], failWith: "RATE_LIMITED" });
    const err = await e.exec(req(1)).catch((x: unknown) => x);
    expect(err).toBeInstanceOf(ProviderError);
    expect((err as ProviderError).message).toBe("RATE_LIMITED (f1)");
  });
  it("rejects an empty script", () => {
    expect(() => new FakeAnswerEngine({ script: [] })).toThrow();
  });
  it("runs through the registry like any provider, in free mode with zero cost", async () => {
    const e = new FakeAnswerEngine({ script: [{ text: "hello" }] });
    const registry = new ProviderRegistry();
    registry.register(e);
    const config = bindingConfigSchema.parse({
      bindings: [
        {
          category: "answer_engine",
          mode: "free",
          chain: [{ providerId: e.id, role: "primary", enabled: true }],
        },
      ],
    });
    const saved: ProviderResult<unknown>[] = [];
    const out = await resolve<AnswerSample[]>(
      {
        registry,
        config,
        breaker: createBreaker(3, 1000),
        hooks: {
          recordUsage: () => undefined,
          saveProvenance: (r) => void saved.push(r),
          allow: () => true,
        },
      },
      "answer_engine",
      req(1),
      { returnsCitations: true },
    );
    expect(out.data[0]?.text).toBe("hello");
    expect(saved).toHaveLength(1);
  });
  it("is skipped when a paid estimate has no budget (caps default to zero)", async () => {
    const e = new FakeAnswerEngine({ script: [{ text: "x" }], estUsdPerSample: 0.01 });
    const registry = new ProviderRegistry();
    registry.register(e);
    const config = bindingConfigSchema.parse({
      bindings: [
        {
          category: "answer_engine",
          mode: "paid",
          chain: [{ providerId: e.id, role: "primary", enabled: true }],
        },
      ],
    });
    await expect(
      resolve(
        {
          registry,
          config,
          breaker: createBreaker(3, 1000),
          hooks: {
            recordUsage: () => undefined,
            saveProvenance: () => undefined,
            allow: () => true,
          },
        },
        "answer_engine",
        req(1),
      ),
    ).rejects.toMatchObject({ code: "NO_DATA" });
    expect(e.calls).toBe(0);
  });
});

describe("no network in the answer-engine code", () => {
  const dir = dirname(fileURLToPath(import.meta.url));
  const files = readdirSync(dir)
    .filter((n) => n.endsWith(".ts") && !n.endsWith(".test.ts"))
    .map((n) => join(dir, n));
  it("has source files to check", () => {
    expect(files.length).toBeGreaterThanOrEqual(5);
    expect(files.every((f) => statSync(f).isFile())).toBe(true);
  });
  it("uses no fetch, http client, socket or AI vendor host", () => {
    const banned = [
      /\bfetch\s*\(/,
      /node:(http|https|net|tls|dgram|dns)/,
      /\bXMLHttpRequest\b/,
      /\bWebSocket\b/,
      /api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis\.com|api\.perplexity\.ai/,
      /process\.env/,
    ];
    for (const f of files) {
      const src = readFileSync(f, "utf8").replace(/^\s*\/\/.*$/gm, "");
      for (const re of banned) expect(re.test(src), `${f} matches ${String(re)}`).toBe(false);
    }
  });
});
