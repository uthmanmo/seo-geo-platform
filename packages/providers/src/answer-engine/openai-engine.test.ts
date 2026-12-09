import { describe, expect, it } from "vitest";
import { bindingConfigSchema } from "../search-data/config.ts";
import { ProviderError } from "../search-data/errors.ts";
import { createBreaker, ProviderRegistry, resolve } from "../search-data/registry.ts";
import {
  buildOpenAiBody,
  OpenAiAnswerEngine,
  type HttpRequest,
  type HttpResponse,
  type HttpTransport,
} from "./openai-engine.ts";
import type { AnswerRequest, AnswerSample } from "./types.ts";

const KEY = "test-key-not-real-0000";
const req = (samples: number, extra: Partial<AnswerRequest> = {}): AnswerRequest => ({
  prompt: "أفضل متجر تمور في جدة",
  lang: "ar",
  samples,
  maxSearchesPerSample: 1,
  ...extra,
});

// Fixtures shaped from the public Responses API docs (web_search_call item, message item with
// url_citation annotations). Hand-written, not captured from a real call.
const okBody = (over: Record<string, unknown> = {}): string =>
  JSON.stringify({
    id: "resp_fixture",
    status: "completed",
    model: "fixture-model",
    output: [
      {
        type: "web_search_call",
        id: "ws_fixture",
        status: "completed",
        action: {
          type: "search",
          query: "dates store Jeddah",
          sources: [
            { type: "url", url: "https://a.example/1" },
            { url: "https://rasad.example/p" },
          ],
        },
      },
      {
        type: "message",
        role: "assistant",
        content: [
          {
            type: "output_text",
            text: "Try Rasad Dates.",
            annotations: [
              {
                type: "url_citation",
                start_index: 4,
                end_index: 9,
                url: "https://rasad.example/p",
                title: "Rasad",
              },
              { type: "file_citation", url: "https://ignored.example" },
            ],
          },
        ],
      },
    ],
    usage: { input_tokens: 2500, output_tokens: 300 },
    ...over,
  });

function harness(
  respond: (n: number, r: HttpRequest) => HttpResponse | Error,
  opts: { key?: string | undefined; live?: boolean } = {},
) {
  const sent: HttpRequest[] = [];
  const transport: HttpTransport = (r) => {
    sent.push(r);
    const out = respond(sent.length, r);
    return out instanceof Error ? Promise.reject(out) : Promise.resolve(out);
  };
  const engine = new OpenAiAnswerEngine({
    baseUrl: "https://api.invalid/",
    model: "fixture-model",
    costClass: "standard",
    estUsdPerSample: 0.01,
    transport,
    apiKey: () => ("key" in opts ? opts.key : KEY),
    liveEnabled: () => opts.live ?? true,
    now: () => new Date("2026-12-09T00:00:00Z"),
  });
  return { engine, sent };
}

describe("inert without a key or with the switch off", () => {
  it("throws NOT_CONFIGURED and never touches the transport", async () => {
    for (const opts of [{ live: false }, { key: undefined }, { key: "" }]) {
      const { engine, sent } = harness(() => ({ status: 200, body: okBody() }), opts);
      await expect(engine.exec(req(1))).rejects.toMatchObject({ code: "NOT_CONFIGURED" });
      expect(sent).toHaveLength(0);
      expect(await engine.health()).toEqual({ ok: false, reason: "NOT_CONFIGURED" });
    }
  });
  it("is healthy only with a key and the switch on", async () => {
    expect(await harness(() => ({ status: 200, body: okBody() })).engine.health()).toEqual({
      ok: true,
    });
  });
  it("requires a base url, a model and a non-negative estimate", () => {
    const base = {
      baseUrl: "https://api.invalid",
      model: "m",
      costClass: "standard" as const,
      estUsdPerSample: 0,
      transport: () => Promise.reject(new Error("no")),
      apiKey: () => undefined,
      liveEnabled: () => false,
    };
    expect(() => new OpenAiAnswerEngine({ ...base, baseUrl: " " })).toThrow();
    expect(() => new OpenAiAnswerEngine({ ...base, model: "" })).toThrow();
    expect(() => new OpenAiAnswerEngine({ ...base, estUsdPerSample: -1 })).toThrow(RangeError);
  });
});

describe("request", () => {
  it("builds the documented shape: web_search tool, sources included, low context, cap, store false", () => {
    expect(buildOpenAiBody("m", req(1, { country: "SA" }), 700, "low")).toEqual({
      model: "m",
      input: "أفضل متجر تمور في جدة",
      instructions: "Answer the question. Use at most one web search.",
      tools: [
        {
          type: "web_search",
          search_context_size: "low",
          user_location: { type: "approximate", country: "SA" },
        },
      ],
      include: ["web_search_call.action.sources"],
      max_output_tokens: 700,
      store: false,
    });
    const noCountry = buildOpenAiBody("m", req(1), 700, "low");
    expect(JSON.stringify(noCountry)).not.toContain("user_location");
  });
  it("sends one call per sample with the bearer key, to the base url plus the responses path", async () => {
    const { engine, sent } = harness(() => ({ status: 200, body: okBody() }));
    await engine.exec(req(3));
    expect(sent).toHaveLength(3);
    expect(sent[0]?.url).toBe("https://api.invalid/v1/responses");
    expect(sent[0]?.headers.authorization).toBe(`Bearer ${KEY}`);
    expect((JSON.parse(sent[0]?.body ?? "{}") as { input: string }).input).toBe(
      "أفضل متجر تمور في جدة",
    );
  });
  it("accepts 1 to 3 samples only, without calling", async () => {
    const { engine, sent } = harness(() => ({ status: 200, body: okBody() }));
    await expect(engine.exec(req(4))).rejects.toMatchObject({ code: "UNSUPPORTED_CAPABILITY" });
    expect(sent).toHaveLength(0);
  });
});

describe("response mapping", () => {
  it("maps text, url citations, sources, search count, tokens and model", async () => {
    const { engine } = harness(() => ({ status: 200, body: okBody() }));
    const r = await engine.exec(req(1));
    const [s] = r.data;
    if (s === undefined) throw new Error("no sample");
    expect(s.text).toBe("Try Rasad Dates.");
    expect(s.citations).toEqual([
      { url: "https://rasad.example/p", title: "Rasad", start: 4, end: 9 },
    ]);
    expect(s.sources).toEqual(["https://a.example/1", "https://rasad.example/p"]);
    expect(s.searchCalls).toBe(1);
    expect(s.overSearchCap).toBe(false);
    expect(s.usageTokens).toEqual({ input: 2500, output: 300 });
    expect(s.model).toBe("fixture-model");
    expect(r.provenance).toMatchObject({
      providerId: "openai_answer_engine",
      method: "api",
      freeTier: "paid",
    });
    expect(r.provenance.fetchedAt).toBe("2026-12-09T00:00:00.000Z");
    expect(r.usage).toEqual({ units: 1, unit: "sample", estCostUsd: 0.01 });
  });
  it("counts searches from the response and flags more than one; page opens do not count", async () => {
    const body = JSON.stringify({
      status: "completed",
      output: [
        { type: "web_search_call", action: { type: "search" } },
        { type: "web_search_call", action: { type: "search" } },
        { type: "web_search_call", action: { type: "open_page" } },
        { type: "message", content: [{ type: "output_text", text: "x" }] },
      ],
    });
    const r = await harness(() => ({ status: 200, body })).engine.exec(req(1));
    expect(r.data[0]?.searchCalls).toBe(2);
    expect(r.data[0]?.overSearchCap).toBe(true);
    expect(r.data[0]?.usageTokens).toEqual({ input: 0, output: 0 });
  });
  it("treats a non-completed response, bad JSON and a wrong shape as UPSTREAM_ERROR", async () => {
    for (const body of [
      okBody({ status: "incomplete" }),
      "not json",
      JSON.stringify({ output: "x" }),
    ]) {
      await expect(
        harness(() => ({ status: 200, body })).engine.exec(req(1)),
      ).rejects.toMatchObject({
        code: "UPSTREAM_ERROR",
      });
    }
  });
});

describe("errors", () => {
  it("maps statuses to codes", async () => {
    for (const [status, code] of [
      [401, "AUTH_REVOKED"],
      [403, "AUTH_REVOKED"],
      [429, "RATE_LIMITED"],
      [500, "UPSTREAM_ERROR"],
      [400, "UPSTREAM_ERROR"],
    ] as const) {
      await expect(
        harness(() => ({ status, body: "{}" })).engine.exec(req(1)),
      ).rejects.toMatchObject({ code });
    }
  });
  it("a transport failure is UPSTREAM_ERROR", async () => {
    await expect(
      harness(() => new Error("socket hang up")).engine.exec(req(1)),
    ).rejects.toMatchObject({
      code: "UPSTREAM_ERROR",
    });
  });
  it("errors carry the code and id only: no key, no upstream text", async () => {
    const leak = `${KEY} secret upstream text`;
    const { engine } = harness(() => ({ status: 500, body: leak }));
    const err = (await engine.exec(req(1)).catch((e: unknown) => e)) as ProviderError;
    expect(err.message).toBe("UPSTREAM_ERROR (openai_answer_engine)");
    expect(JSON.stringify(err)).not.toContain(KEY);
    const err2 = (await harness(() => new Error(leak))
      .engine.exec(req(1))
      .catch((e: unknown) => e)) as ProviderError;
    expect(err2.message).not.toContain(KEY);
  });
  it("one failed sample does not void the others; all failed throws the first error", async () => {
    const mixed = harness((n) =>
      n === 2 ? { status: 429, body: "" } : { status: 200, body: okBody() },
    );
    const r = await mixed.engine.exec(req(3));
    expect(r.data).toHaveLength(2);
    expect(r.usage.units).toBe(2);
    expect(r.provenance.notes).toEqual(["partial: 2 of 3"]);
    const all = harness((n) => ({ status: n === 1 ? 429 : 500, body: "" }));
    await expect(all.engine.exec(req(2))).rejects.toMatchObject({ code: "RATE_LIMITED" });
  });
});

describe("through the registry", () => {
  const run = (mode: "free" | "paid", perRun: number) => {
    const { engine, sent } = harness(() => ({ status: 200, body: okBody() }));
    const registry = new ProviderRegistry();
    registry.register(engine);
    const config = bindingConfigSchema.parse({
      bindings: [
        {
          category: "answer_engine",
          mode,
          chain: [{ providerId: engine.id, role: "primary", enabled: true }],
          budget: { monthlyUsdCap: perRun, perRunUsdCap: perRun },
        },
      ],
    });
    const call = resolve<AnswerSample[]>(
      {
        registry,
        config,
        breaker: createBreaker(3, 1000),
        hooks: { recordUsage: () => undefined, saveProvenance: () => undefined, allow: () => true },
      },
      "answer_engine",
      req(3),
      { returnsCitations: true, liveSearch: true },
    );
    return { call, sent };
  };
  it("is skipped in free mode and with a zero budget: nothing is sent", async () => {
    const a = run("free", 0);
    await expect(a.call).rejects.toMatchObject({ code: "NO_DATA" });
    expect(a.sent).toHaveLength(0);
    const b = run("paid", 0);
    await expect(b.call).rejects.toMatchObject({ code: "NO_DATA" });
    expect(b.sent).toHaveLength(0);
  });
  it("runs in paid mode when the per-run cap covers the estimate (3 x 0.01)", async () => {
    const c = run("paid", 0.05);
    expect((await c.call).data).toHaveLength(3);
  });
});
