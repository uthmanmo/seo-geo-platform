import type { BindingConfig } from "./config.ts";
import { ProviderError } from "./errors.ts";
import type {
  Provider,
  ProviderCategory,
  ProviderResult,
  RequiredCapabilities,
  Usage,
} from "./types.ts";

export interface Hooks {
  /** Feeds sv_provider_usage. */
  recordUsage(providerId: string, usage: Usage): void | Promise<void>;
  /** Feeds sv_data_provenance. */
  saveProvenance(result: ProviderResult<unknown>): void | Promise<void>;
  /** Quota or budget gate. Returning false skips the provider. */
  allow(provider: Provider, estimate: Usage): boolean | Promise<boolean>;
}

export interface Breaker {
  isOpen(providerId: string): boolean;
  onError(providerId: string, error: unknown): void;
  onSuccess(providerId: string): void;
}

/** Opens after `threshold` errors in a row, closes after `cooldownMs`. Time is injected. */
export function createBreaker(
  threshold: number,
  cooldownMs: number,
  now: () => number = Date.now,
): Breaker {
  const state = new Map<string, { fails: number; openedAt: number | undefined }>();
  return {
    isOpen(id) {
      const s = state.get(id);
      if (s?.openedAt === undefined) return false;
      if (now() - s.openedAt >= cooldownMs) {
        state.set(id, { fails: 0, openedAt: undefined });
        return false;
      }
      return true;
    },
    onError(id) {
      const s = state.get(id) ?? { fails: 0, openedAt: undefined };
      s.fails += 1;
      if (s.fails >= threshold) s.openedAt = now();
      state.set(id, s);
    },
    onSuccess(id) {
      state.set(id, { fails: 0, openedAt: undefined });
    },
  };
}

export function meetsCapabilities(provider: Provider, required: RequiredCapabilities): boolean {
  const have = provider.capabilities();
  for (const [key, want] of Object.entries(required)) {
    const got = have[key];
    if (got === undefined || got === "TO_VERIFY") return false;
    if (typeof want === "boolean") {
      if (got !== want) return false;
    } else if (typeof want === "number") {
      if (typeof got !== "number" || got < want) return false;
    } else if (Array.isArray(want)) {
      if (!Array.isArray(got) || !want.every((w) => got.includes(w))) return false;
    } else {
      return false; // a request cannot require TO_VERIFY
    }
  }
  return true;
}

export class ProviderRegistry {
  private readonly providers = new Map<string, Provider<never>>();

  register(provider: Provider<never>): void {
    if (this.providers.has(provider.id))
      throw new Error(`provider already registered: ${provider.id}`);
    this.providers.set(provider.id, provider);
  }

  get(id: string): Provider<never> | undefined {
    return this.providers.get(id);
  }

  ids(): string[] {
    return [...this.providers.keys()].sort();
  }
}

export interface ResolveOptions {
  registry: ProviderRegistry;
  config: BindingConfig;
  hooks: Hooks;
  breaker: Breaker;
}

/**
 * Walks the category's chain: skips disabled, shadow, unknown, incapable, over-quota and
 * circuit-open links, and falls back on error. Throws NO_DATA when nothing answered
 * (or UNSUPPORTED_CAPABILITY when every candidate lacked the capability).
 * A TOS_BLOCKED error from a provider is never retried on it and never opens a fallback
 * around the block: it is skipped like any other error.
 */
export async function resolve<Res>(
  opts: ResolveOptions,
  category: ProviderCategory,
  req: unknown,
  required: RequiredCapabilities = {},
): Promise<ProviderResult<Res>> {
  const binding = opts.config.bindings.find((b) => b.category === category);
  if (binding === undefined) throw new ProviderError("NO_DATA");
  let sawCapable = false;
  let sawIncapable = false;
  for (const link of binding.chain) {
    if (!link.enabled || link.role === "shadow") continue;
    if (link.legalFlag !== undefined) continue; // belt and braces: config parsing refuses it too
    const provider = opts.registry.get(link.providerId) as Provider<unknown, Res> | undefined;
    if (provider?.category !== category) continue;
    if (!meetsCapabilities(provider, required)) {
      sawIncapable = true;
      continue;
    }
    sawCapable = true;
    if (opts.breaker.isOpen(provider.id)) continue;
    const estimate = provider.estimateCost(req);
    if (binding.mode === "free" && (estimate.estCostUsd ?? 0) > 0) continue; // free mode never pays
    if (
      estimate.estCostUsd !== undefined &&
      binding.budget.perRunUsdCap < estimate.estCostUsd &&
      binding.mode !== "free"
    ) {
      continue;
    }
    if (!(await opts.hooks.allow(provider, estimate))) continue;
    try {
      const res = await provider.exec(req);
      opts.breaker.onSuccess(provider.id);
      await opts.hooks.recordUsage(provider.id, res.usage);
      await opts.hooks.saveProvenance(res);
      return res;
    } catch (error) {
      opts.breaker.onError(provider.id, error);
    }
  }
  throw new ProviderError(sawIncapable && !sawCapable ? "UNSUPPORTED_CAPABILITY" : "NO_DATA");
}
