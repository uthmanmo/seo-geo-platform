import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ProviderError } from "../search-data/errors.ts";
import { compareMeasuredToAssumed } from "./cost-compare.ts";
import { readAiEngineConfig } from "./engine-config.ts";
import { GuardedAnswerEngine, type EngineCallRecord } from "./guarded-engine.ts";
import { OpenAiAnswerEngine, type HttpTransport } from "./openai-engine.ts";

// Test-only transport to the local fake server (the source files here must not use fetch).
const createFetchTransport = (): HttpTransport => async (r) => {
  const res = await fetch(r.url, { method: r.method, headers: r.headers, body: r.body });
  return { status: res.status, body: await res.text() };
};

const KEY = "sk-test-secret-0000";
let server: Server;
let base = "";
let hits = 0;
let lastAuth = "";

beforeAll(async () => {
  server = createServer((req, res) => {
    hits += 1;
    lastAuth = req.headers.authorization ?? "";
    req.resume();
    req.on("end", () => {
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify({
          output: [
            {
              type: "message",
              content: [{ type: "output_text", text: "Answer about Acme.", annotations: [] }],
            },
          ],
          usage: { input_tokens: 1000, output_tokens: 500 },
        }),
      );
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
});
afterAll(() => {
  server.close();
});

function build(opts: {
  live?: boolean;
  killed?: boolean;
  key?: string | undefined;
  spent?: number;
  cap?: number;
}) {
  const log: EngineCallRecord[] = [];
  const inner = new OpenAiAnswerEngine({
    baseUrl: base,
    model: "m",
    costClass: "standard",
    estUsdPerSample: 0.02,
    transport: createFetchTransport(),
    apiKey: () => ("key" in opts ? opts.key : KEY),
    liveEnabled: () => opts.live ?? true,
  });
  const engine = new GuardedAnswerEngine({
    inner,
    hooks: {
      spentThisMonthUsd: () => Promise.resolve(opts.spent ?? 0),
      record: (e) => {
        log.push(e);
        return Promise.resolve();
      },
    },
    monthlyUsdCap: opts.cap ?? 1,
    estUsdPerSample: 0.02,
    rates: { inputPerMTok: 1, outputPerMTok: 2, per1kSearches: 10 },
    killed: () => opts.killed ?? false,
    liveEnabled: () => opts.live ?? true,
    inFlight: { usd: 0 },
  });
  return { engine, log };
}
const req = {
  prompt: "best crm",
  lang: "en" as const,
  samples: 3,
  maxSearchesPerSample: 1 as const,
};

describe("guarded engine against a local fake server", () => {
  it("calls with the key, logs per-call cost", async () => {
    hits = 0;
    const { engine, log } = build({});
    const res = await engine.exec(req);
    expect(res.data.length).toBe(3);
    expect(hits).toBe(3);
    expect(lastAuth).toBe(`Bearer ${KEY}`);
    expect(log).toHaveLength(1);
    expect(log[0]?.estUsd).toBeCloseTo(0.06);
    expect(log[0]?.inputTokens).toBe(3000);
    expect(log[0]?.measuredUsd).toBeCloseTo(0.003 + 0.003, 6);
  });
  it("sends nothing when the live flag is false", async () => {
    hits = 0;
    const { engine, log } = build({ live: false });
    await expect(engine.exec(req)).rejects.toMatchObject({ code: "NOT_CONFIGURED" });
    expect(hits).toBe(0);
    expect(log).toHaveLength(0);
  });
  it("sends nothing when the kill switch is on", async () => {
    hits = 0;
    const { engine } = build({ killed: true });
    await expect(engine.exec(req)).rejects.toMatchObject({ code: "NOT_CONFIGURED" });
    expect(hits).toBe(0);
  });
  it("sends nothing without a key", async () => {
    hits = 0;
    const { engine } = build({ key: undefined });
    await expect(engine.exec(req)).rejects.toBeInstanceOf(ProviderError);
    expect(hits).toBe(0);
  });
  it("refuses when the cap would be passed, before any call", async () => {
    hits = 0;
    const { engine, log } = build({ spent: 0.95, cap: 1 });
    await expect(engine.exec(req)).rejects.toMatchObject({ code: "BUDGET_EXCEEDED" });
    expect(hits).toBe(0);
    expect(log).toHaveLength(0);
  });
  it("refuses when the spend is unreadable", async () => {
    const { engine } = build({ spent: Number.NaN });
    await expect(engine.exec(req)).rejects.toMatchObject({ code: "BUDGET_EXCEEDED" });
  });
  it("never puts the key in an error", async () => {
    server.close();
    const { engine } = build({});
    const err = await engine.exec(req).catch((e: unknown) => e);
    expect((err as Error).message).not.toContain(KEY);
    expect((err as Error).message).not.toContain("127.0.0.1");
    await new Promise<void>((r) => server.listen(Number(new URL(base).port), "127.0.0.1", r));
  });
});

describe("config and cost comparison", () => {
  const full = {
    AI_ENGINE_BASE_URL: "https://api.example.test",
    AI_ENGINE_MODEL_STANDARD: "a",
    AI_ENGINE_MODEL_PREMIUM: "b",
    AI_ENGINE_MONTHLY_USD_CAP: "50",
    AI_ENGINE_EST_USD_PER_SAMPLE_STANDARD: "0.02",
    AI_ENGINE_EST_USD_PER_SAMPLE_PREMIUM: "0.035",
  };
  it("is off without a cap and with the kill switch", () => {
    expect(readAiEngineConfig({})).toEqual({ ok: false, reason: "incomplete" });
    expect(readAiEngineConfig({ ...full, AI_ENGINE_MONTHLY_USD_CAP: undefined }).ok).toBe(false);
    expect(readAiEngineConfig({ ...full, AI_ENGINE_MONTHLY_USD_CAP: "0" }).ok).toBe(false);
    expect(readAiEngineConfig({ ...full, AI_ENGINE_KILL_SWITCH: "true" })).toEqual({
      ok: false,
      reason: "kill_switch",
    });
    expect(readAiEngineConfig({ ...full, AI_ENGINE_BASE_URL: "http://x" })).toEqual({
      ok: false,
      reason: "invalid",
    });
  });
  it("reads a complete config", () => {
    const r = readAiEngineConfig(full);
    expect(r.ok && r.config.monthlyUsdCap).toBe(50);
    expect(r.ok && r.config.rates).toBeNull();
  });
  it("compares measured with assumed and reports no data as null", () => {
    const out = compareMeasuredToAssumed(
      [
        { costClass: "standard", samplesReturned: 3, measuredUsd: 0.09 },
        { costClass: "standard", samplesReturned: 3, measuredUsd: null },
      ],
      { standard: 0.02, premium: 0.035 },
    );
    expect(out[0]?.measuredPerSampleUsd).toBeCloseTo(0.03);
    expect(out[0]?.overAssumption).toBe(true);
    expect(out[1]?.measuredPerSampleUsd).toBeNull();
    expect(out[1]?.overAssumption).toBeNull();
  });
});
