// Z0.2: shared provider types (addendum ب-1). Types and a registry only: no real provider, no network call.

export const PROVIDER_CATEGORIES = [
  "crawl",
  "performance",
  "owned_data",
  "keyword_metrics",
  "question_source",
  "serp",
  "backlink",
  "schema_validation",
  "llm",
  "answer_engine",
  "arabic_nlp",
  "report_renderer",
  "notification",
  "infra",
] as const;
export type ProviderCategory = (typeof PROVIDER_CATEGORIES)[number];

export const FREE_TIERS = ["F0", "F1", "F2", "F3", "F4", "paid"] as const;
export type FreeTier = (typeof FREE_TIERS)[number];

export const PRECISIONS = ["exact", "average", "estimate", "proxy"] as const;
export type Precision = (typeof PRECISIONS)[number];

export const METHODS = ["api", "client_owned", "assisted", "estimate", "self_hosted"] as const;
export type Method = (typeof METHODS)[number];

export interface Provenance {
  providerId: string;
  method: Method;
  /** ISO 8601 */
  fetchedAt: string;
  /** Date of the data itself, which can differ from fetchedAt. ISO 8601 */
  dataAsOf?: string;
  freeTier: FreeTier;
  /** Required, shown in the UI. */
  precision: Precision;
  notes?: string[];
}

export interface Usage {
  units: number;
  unit: string;
  estCostUsd?: number;
}

export interface ProviderResult<T> {
  data: T;
  provenance: Provenance;
  usage: Usage;
  /** 0..1 when it applies */
  confidence?: number;
}

export type CapabilityValue = boolean | string[] | number | "TO_VERIFY";
export type Capabilities = Record<string, CapabilityValue>;

export interface HealthStatus {
  ok: boolean;
  reason?: string;
  quotaRemaining?: number;
}

export interface Provider<Req = unknown, Res = unknown> {
  readonly id: string;
  readonly category: ProviderCategory;
  capabilities(): Capabilities;
  health(): Promise<HealthStatus>;
  estimateCost(req: Req): Usage;
  /** Does the real work. The registry calls this, product code does not. */
  exec(req: Req): Promise<ProviderResult<Res>>;
}

/** What a request needs from a provider. A capability is met when the provider reports it truthy and not TO_VERIFY. */
export type RequiredCapabilities = Record<string, CapabilityValue>;
