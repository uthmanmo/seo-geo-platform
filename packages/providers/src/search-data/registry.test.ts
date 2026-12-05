import { describe, expect, it } from "vitest";
import { bindingConfigSchema, type BindingConfig } from "./config.ts";
import { ProviderError } from "./errors.ts";
import {
  createBreaker,
  meetsCapabilities,
  ProviderRegistry,
  resolve,
  type Hooks,
} from "./registry.ts";
import type { Capabilities, Provider, ProviderCategory, ProviderResult, Usage } from "./types.ts";

function fake(
  id: string,
  opts: {
    category?: ProviderCategory;
    caps?: Capabilities;
    fail?: boolean;
    cost?: number;
    calls?: string[];
  } = {},
): Provider<string, string> {
  return {
    id,
    category: opts.category ?? "serp",
    capabilities: () => opts.caps ?? { organicRank: true },
    health: () => Promise.resolve({ ok: true }),
    estimateCost: () => ({
      units: 1,
      unit: "call",
      ...(opts.cost === undefined ? {} : { estCostUsd: opts.cost }),
    }),
    exec: (req): Promise<ProviderResult<string>> => {
      opts.calls?.push(id);
      if (opts.fail === true) return Promise.reject(new ProviderError("UPSTREAM_ERROR", id));
      return Promise.resolve({
        data: `${id}:${req}`,
        provenance: {
          providerId: id,
          method: "self_hosted",
          fetchedAt: "2026-12-05T00:00:00Z",
          freeTier: "F0",
          precision: "proxy",
        },
        usage: { units: 1, unit: "call" },
      });
    },
  };
}

function cfg(
  chain: BindingConfig["bindings"][number]["chain"],
  mode: "free" | "paid" | "hybrid" = "free",
  cap = 0,
): BindingConfig {
  return bindingConfigSchema.parse({
    bindings: [
      { category: "serp", mode, chain, budget: { monthlyUsdCap: cap, perRunUsdCap: cap } },
    ],
  });
}

const link = (
  providerId: string,
  enabled = true,
  role: "primary" | "fallback" | "shadow" = "primary",
) => ({ providerId, role, enabled });

function setup(providers: Provider<string, string>[], config: BindingConfig, allow = true) {
  const registry = new ProviderRegistry();
  for (const p of providers) registry.register(p);
  const usage: [string, Usage][] = [];
  const saved: string[] = [];
  const hooks: Hooks = {
    recordUsage: (id, u) => void usage.push([id, u]),
    saveProvenance: (r) => void saved.push(r.provenance.providerId),
    allow: () => allow,
  };
  const breaker = createBreaker(2, 1000, () => clock.t);
  return { opts: { registry, config, hooks, breaker }, usage, saved };
}
const clock = { t: 0 };

describe("resolve", () => {
  it("uses the first enabled capable provider and records usage and provenance", async () => {
    const s = setup([fake("a"), fake("b")], cfg([link("a"), link("b", true, "fallback")]));
    const r = await resolve<string>(s.opts, "serp", "k");
    expect(r.data).toBe("a:k");
    expect(s.usage.map((u) => u[0])).toEqual(["a"]);
    expect(s.saved).toEqual(["a"]);
  });

  it("never calls a disabled provider or a shadow link", async () => {
    const calls: string[] = [];
    const s = setup(
      [fake("a", { calls }), fake("b", { calls }), fake("c", { calls })],
      cfg([link("a", false), link("b", true, "shadow"), link("c", true, "fallback")]),
    );
    expect((await resolve<string>(s.opts, "serp", "k")).data).toBe("c:k");
    expect(calls).toEqual(["c"]);
  });

  it("falls back on error and opens the breaker after repeated errors", async () => {
    const calls: string[] = [];
    const s = setup(
      [fake("a", { fail: true, calls }), fake("b", { calls })],
      cfg([link("a"), link("b", true, "fallback")]),
    );
    clock.t = 0;
    await resolve(s.opts, "serp", "1");
    await resolve(s.opts, "serp", "2");
    await resolve(s.opts, "serp", "3");
    expect(calls).toEqual(["a", "b", "a", "b", "b"]);
    clock.t = 2000;
    await resolve(s.opts, "serp", "4");
    expect(calls.slice(-2)).toEqual(["a", "b"]);
  });

  it("skips providers lacking a required capability and reports UNSUPPORTED_CAPABILITY", async () => {
    const s = setup([fake("a", { caps: { exactDailyCheck: false } })], cfg([link("a")]));
    await expect(resolve(s.opts, "serp", "k", { exactDailyCheck: true })).rejects.toMatchObject({
      code: "UNSUPPORTED_CAPABILITY",
    });
  });

  it("treats TO_VERIFY as not meeting a capability", () => {
    expect(
      meetsCapabilities(fake("a", { caps: { cityLevel: "TO_VERIFY" } }), { cityLevel: true }),
    ).toBe(false);
    expect(meetsCapabilities(fake("a", { caps: { maxDepth: 100 } }), { maxDepth: 50 })).toBe(true);
    expect(
      meetsCapabilities(fake("a", { caps: { devices: ["desktop"] } }), { devices: ["mobile"] }),
    ).toBe(false);
  });

  it("free mode never calls a provider that would cost money", async () => {
    const calls: string[] = [];
    const s = setup([fake("paid", { cost: 0.01, calls })], cfg([link("paid")]));
    await expect(resolve(s.opts, "serp", "k")).rejects.toMatchObject({ code: "NO_DATA" });
    expect(calls).toEqual([]);
  });

  it("a paid provider needs a per-run cap at or above its estimate", async () => {
    const calls: string[] = [];
    const none = setup([fake("paid", { cost: 0.01, calls })], cfg([link("paid")], "paid", 0));
    await expect(resolve(none.opts, "serp", "k")).rejects.toMatchObject({ code: "NO_DATA" });
    const some = setup([fake("paid", { cost: 0.01, calls })], cfg([link("paid")], "paid", 1));
    expect((await resolve<string>(some.opts, "serp", "k")).data).toBe("paid:k");
  });

  it("respects the quota gate and a missing binding", async () => {
    const blocked = setup([fake("a")], cfg([link("a")]), false);
    await expect(resolve(blocked.opts, "serp", "k")).rejects.toMatchObject({ code: "NO_DATA" });
    await expect(resolve(blocked.opts, "llm", "k")).rejects.toMatchObject({ code: "NO_DATA" });
  });

  it("ignores a provider registered under another category", async () => {
    const s = setup([fake("a", { category: "llm" })], cfg([link("a")]));
    await expect(resolve(s.opts, "serp", "k")).rejects.toMatchObject({ code: "NO_DATA" });
  });
});

describe("config and registry", () => {
  it("refuses a legal-flagged link that is enabled", () => {
    const r = bindingConfigSchema.safeParse({
      bindings: [{ category: "suggest_x", mode: "free", chain: [] }],
    });
    expect(r.success).toBe(false);
    const flagged = bindingConfigSchema.safeParse({
      bindings: [
        {
          category: "serp",
          mode: "free",
          chain: [{ providerId: "x", role: "primary", enabled: true, legalFlag: "R2" }],
        },
      ],
    });
    expect(flagged.success).toBe(false);
    const off = bindingConfigSchema.safeParse({
      bindings: [
        {
          category: "serp",
          mode: "free",
          chain: [{ providerId: "x", role: "primary", enabled: false, legalFlag: "R2" }],
        },
      ],
    });
    expect(off.success).toBe(true);
  });

  it("refuses a budget in free mode, duplicate categories and unknown keys", () => {
    const base = {
      category: "serp",
      mode: "free",
      chain: [{ providerId: "a", role: "primary", enabled: true }],
    };
    expect(
      bindingConfigSchema.safeParse({ bindings: [{ ...base, budget: { monthlyUsdCap: 5 } }] })
        .success,
    ).toBe(false);
    expect(bindingConfigSchema.safeParse({ bindings: [base, base] }).success).toBe(false);
    expect(bindingConfigSchema.safeParse({ bindings: [{ ...base, extra: 1 }] }).success).toBe(
      false,
    );
  });

  it("defaults the budget to zero and refuses double registration", () => {
    const c = bindingConfigSchema.parse({
      bindings: [
        {
          category: "serp",
          mode: "free",
          chain: [{ providerId: "a", role: "primary", enabled: true }],
        },
      ],
    });
    expect(c.bindings[0]?.budget).toEqual({ monthlyUsdCap: 0, perRunUsdCap: 0 });
    const reg = new ProviderRegistry();
    reg.register(fake("a"));
    expect(() => {
      reg.register(fake("a"));
    }).toThrow();
  });

  it("ProviderError messages carry only a code and an id", () => {
    expect(new ProviderError("TOS_BLOCKED", "x").message).toBe("TOS_BLOCKED (x)");
  });
});
