// ADR-016 slice 3: the OpenAI answer engine behind the provider layer. INERT by design.
// - No network code lives here. Every request goes through an injected `transport`; the real one
//   (a thin wrapper over the platform HTTP client) is written when the owner supplies a key.
// - No host name is built in: `baseUrl` is a required option. No environment access: the key and
//   the live switch are passed in as functions.
// - Without a key or with the live switch off, exec throws NOT_CONFIGURED before the transport is touched.
// - Errors carry a code and the provider id only: never upstream text, URLs or the key.
// The request and response shapes follow OpenAI's public Responses API docs (web_search tool,
// url_citation annotations, web_search_call.action.sources). They are tested against fixtures
// shaped from those docs only. UNVERIFIED against a real response until a key exists.
import { z } from "zod";
import { ProviderError } from "../search-data/errors.ts";
import type { Capabilities, HealthStatus, ProviderResult, Usage } from "../search-data/types.ts";
import type { AnswerEngineProvider, AnswerRequest, AnswerSample, CostClass } from "./types.ts";

export interface HttpRequest {
  url: string;
  method: "POST";
  headers: Record<string, string>;
  body: string;
  timeoutMs: number;
}
export interface HttpResponse {
  status: number;
  body: string;
}
export type HttpTransport = (req: HttpRequest) => Promise<HttpResponse>;

export interface OpenAiAnswerEngineOptions {
  /** Required, no default: the base URL of the API, for example set by deploy config. */
  baseUrl: string;
  /** Model id from the binding config. Never a constant in code: models are retired on a schedule. */
  model: string;
  costClass: CostClass;
  /** Estimated USD per sample, for the registry's budget gates. Required so a gate can never be skipped. */
  estUsdPerSample: number;
  transport: HttpTransport;
  /** Returns the key, or undefined when none is set. Called per request, never stored. */
  apiKey: () => string | undefined;
  /** The AI_VISIBILITY_LIVE_ENABLED switch, read by the caller. */
  liveEnabled: () => boolean;
  id?: string;
  /** Output cap per sample: part of the cost control. */
  maxOutputTokens?: number;
  searchContextSize?: "low" | "medium" | "high";
  timeoutMs?: number;
  now?: () => Date;
}

const SYSTEM_TEXT = "Answer the question. Use at most one web search.";

const contentItem = z.looseObject({
  type: z.string(),
  text: z.string().optional(),
  annotations: z
    .array(
      z.looseObject({
        type: z.string(),
        url: z.string().optional(),
        title: z.string().optional(),
        start_index: z.number().optional(),
        end_index: z.number().optional(),
      }),
    )
    .optional(),
});
const outputItem = z.looseObject({
  type: z.string(),
  action: z
    .looseObject({
      type: z.string().optional(),
      sources: z.array(z.looseObject({ url: z.string().optional() })).optional(),
    })
    .optional(),
  content: z.array(contentItem).optional(),
});
const responseSchema = z.looseObject({
  status: z.string().optional(),
  model: z.string().optional(),
  output: z.array(outputItem),
  usage: z
    .looseObject({ input_tokens: z.number().optional(), output_tokens: z.number().optional() })
    .optional(),
});

export class OpenAiAnswerEngine implements AnswerEngineProvider {
  readonly id: string;
  readonly category = "answer_engine" as const;
  readonly costClass: CostClass;

  constructor(private readonly o: OpenAiAnswerEngineOptions) {
    if (o.baseUrl.trim() === "") throw new Error("baseUrl is required");
    if (o.model.trim() === "") throw new Error("model is required");
    if (!Number.isFinite(o.estUsdPerSample) || o.estUsdPerSample < 0) {
      throw new RangeError("estUsdPerSample must be >= 0");
    }
    this.id = o.id ?? "openai_answer_engine";
    this.costClass = o.costClass;
  }

  capabilities(): Capabilities {
    return {
      engine: ["openai"],
      returnsCitations: true,
      liveSearch: true,
      maxSearchesPerSample: 1,
    };
  }

  health(): Promise<HealthStatus> {
    if (!this.configured()) return Promise.resolve({ ok: false, reason: "NOT_CONFIGURED" });
    return Promise.resolve({ ok: true });
  }

  estimateCost(req: AnswerRequest): Usage {
    return {
      units: req.samples,
      unit: "sample",
      estCostUsd: this.o.estUsdPerSample * req.samples,
    };
  }

  async exec(req: AnswerRequest): Promise<ProviderResult<AnswerSample[]>> {
    if (!this.configured()) throw new ProviderError("NOT_CONFIGURED", this.id);
    if (!Number.isInteger(req.samples) || req.samples < 1 || req.samples > 3) {
      throw new ProviderError("UNSUPPORTED_CAPABILITY", this.id);
    }
    // Separate calls, so one failed sample does not void the others.
    const samples: AnswerSample[] = [];
    let firstError: ProviderError | undefined;
    for (let i = 0; i < req.samples; i += 1) {
      try {
        samples.push(await this.one(req));
      } catch (error) {
        firstError ??=
          error instanceof ProviderError ? error : new ProviderError("UPSTREAM_ERROR", this.id);
      }
    }
    if (samples.length === 0 && firstError !== undefined) throw firstError;
    return {
      data: samples,
      provenance: {
        providerId: this.id,
        method: "api",
        fetchedAt: (this.o.now?.() ?? new Date()).toISOString(),
        freeTier: "paid",
        precision: "proxy",
        notes:
          samples.length < req.samples
            ? [`partial: ${String(samples.length)} of ${String(req.samples)}`]
            : [],
      },
      usage: {
        units: samples.length,
        unit: "sample",
        estCostUsd: this.o.estUsdPerSample * samples.length,
      },
    };
  }

  private configured(): boolean {
    const key = this.o.apiKey();
    return this.o.liveEnabled() && key !== undefined && key !== "";
  }

  /** One sample: one call to the transport. */
  private async one(req: AnswerRequest): Promise<AnswerSample> {
    const key = this.o.apiKey();
    if (key === undefined || key === "") throw new ProviderError("NOT_CONFIGURED", this.id);
    let res: HttpResponse;
    try {
      res = await this.o.transport({
        url: `${this.o.baseUrl.replace(/\/+$/, "")}/v1/responses`,
        method: "POST",
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
        body: JSON.stringify(
          buildOpenAiBody(
            this.o.model,
            req,
            this.o.maxOutputTokens ?? 700,
            this.o.searchContextSize ?? "low",
          ),
        ),
        timeoutMs: this.o.timeoutMs ?? 60_000,
      });
    } catch {
      throw new ProviderError("UPSTREAM_ERROR", this.id);
    }
    if (res.status === 401 || res.status === 403) throw new ProviderError("AUTH_REVOKED", this.id);
    if (res.status === 429) throw new ProviderError("RATE_LIMITED", this.id);
    if (res.status < 200 || res.status >= 300) throw new ProviderError("UPSTREAM_ERROR", this.id);
    let parsed: z.infer<typeof responseSchema>;
    try {
      parsed = responseSchema.parse(JSON.parse(res.body));
    } catch {
      throw new ProviderError("UPSTREAM_ERROR", this.id);
    }
    if (parsed.status !== undefined && parsed.status !== "completed") {
      throw new ProviderError("UPSTREAM_ERROR", this.id);
    }
    return toSample(parsed, req, this.o.model);
  }
}

export function buildOpenAiBody(
  model: string,
  req: AnswerRequest,
  maxOutputTokens: number,
  searchContextSize: "low" | "medium" | "high",
): Record<string, unknown> {
  const tool: Record<string, unknown> = {
    type: "web_search",
    search_context_size: searchContextSize,
  };
  if (req.country !== undefined) tool.user_location = { type: "approximate", country: req.country };
  return {
    model,
    // The prompt goes in unchanged.
    input: req.prompt,
    instructions: SYSTEM_TEXT,
    tools: [tool],
    include: ["web_search_call.action.sources"],
    max_output_tokens: maxOutputTokens,
    // UNVERIFIED: whether store:false is accepted on a web-search call. Checked by the contract test once a key exists.
    store: false,
  };
}

function toSample(
  r: z.infer<typeof responseSchema>,
  req: AnswerRequest,
  model: string,
): AnswerSample {
  let text = "";
  const citations: AnswerSample["citations"] = [];
  const sources = new Set<string>();
  let searchCalls = 0;
  for (const item of r.output) {
    if (item.type === "web_search_call") {
      // Only search actions are billed as searches; opening or reading a page is not counted here.
      if (item.action?.type === undefined || item.action.type === "search") searchCalls += 1;
      for (const s of item.action?.sources ?? []) if (s.url !== undefined) sources.add(s.url);
    } else if (item.type === "message") {
      for (const c of item.content ?? []) {
        if (c.type !== "output_text") continue;
        text += c.text ?? "";
        for (const a of c.annotations ?? []) {
          if (a.type !== "url_citation" || a.url === undefined) continue;
          citations.push({
            url: a.url,
            ...(a.title === undefined ? {} : { title: a.title }),
            ...(a.start_index === undefined ? {} : { start: a.start_index }),
            ...(a.end_index === undefined ? {} : { end: a.end_index }),
          });
        }
      }
    }
  }
  return {
    text,
    citations,
    sources: [...sources],
    searchCalls,
    overSearchCap: searchCalls > req.maxSearchesPerSample,
    usageTokens: { input: r.usage?.input_tokens ?? 0, output: r.usage?.output_tokens ?? 0 },
    model: r.model ?? model,
  };
}
