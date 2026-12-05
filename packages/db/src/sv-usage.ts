// Z1.0: quota gate, usage recorder and provenance writer for the search-data registry.
// They plug into the registry Hooks (packages/providers/src/search-data/registry.ts) through
// structural types, so this package does not import the providers package and no network is used.
// Every call runs inside the caller's tenant transaction (`withTenant`), so the row level security
// policies of sv_provider_usage, sv_provider_bindings and sv_data_provenance apply as usual.
//
// Gate rules (deny by default):
//  1. No binding for the provider's category: deny.
//  2. Free mode: allow only when the estimated cost is absent or zero.
//  3. Paid or hybrid: deny when the cost is unknown, above the per-run cap, or when this
//     calendar month's recorded spend (UTC, all providers of the category) plus the estimate
//     would pass the monthly cap.
//  4. Optional unit limit per provider (from config, never invented here): deny when this month's
//     recorded units plus the estimate would pass it.
// Limit: the gate reads usage and the recorder writes it in separate transactions, so two calls
// at the same moment can each pass the gate. The caps are a guard rail for spend, not a lock. The
// binding's check constraints still force zero caps in free mode.

export interface Queryable {
  query(
    sql: string,
    params?: unknown[],
  ): Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>;
}

export type WithTenant = <T>(fn: (db: Queryable) => Promise<T>) => Promise<T>;

export interface UsageLike {
  units: number;
  unit: string;
  estCostUsd?: number;
}

export interface ProviderLike {
  id: string;
  category: string;
}

export interface ResultLike {
  provenance: {
    providerId: string;
    method: string;
    fetchedAt: string;
    dataAsOf?: string;
    freeTier: string;
    precision: string;
    notes?: string[];
  };
}

export interface SvHooksOptions {
  withTenant: WithTenant;
  workspaceId: string;
  siteId?: string;
  /** What the provenance rows label. Required only when saveProvenance is used. */
  subject?: { table: string; id: string };
  /** Per-provider unit limits per month, from config. Providers not listed have no unit limit. */
  unitLimits?: Record<string, number>;
  now?: () => Date;
}

export interface SvHooks {
  recordUsage(providerId: string, usage: UsageLike): Promise<void>;
  saveProvenance(result: ResultLike): Promise<void>;
  allow(provider: ProviderLike, estimate: UsageLike): Promise<boolean>;
}

export function monthStartUtc(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

const num = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v));

export function createSvHooks(options: SvHooksOptions): SvHooks {
  const clock = options.now ?? (() => new Date());
  const { withTenant, workspaceId } = options;
  const siteId = options.siteId ?? null;

  return {
    async recordUsage(providerId, usage) {
      await withTenant(async (db) => {
        await db.query(
          `insert into sv_provider_usage (workspace_id, site_id, provider_id, units, unit, est_cost_usd, occurred_at)
           values ($1, $2, $3, $4, $5, $6, $7)`,
          [
            workspaceId,
            siteId,
            providerId,
            usage.units,
            usage.unit,
            usage.estCostUsd ?? null,
            clock().toISOString(),
          ],
        );
      });
    },

    async saveProvenance(result) {
      const subject = options.subject;
      if (subject === undefined) throw new Error("saveProvenance needs a subject");
      const p = result.provenance;
      await withTenant(async (db) => {
        await db.query(
          `insert into sv_data_provenance
             (workspace_id, site_id, provider_id, subject_table, subject_id, method, free_tier, precision,
              fetched_at, data_as_of, notes)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            workspaceId,
            siteId,
            p.providerId,
            subject.table,
            subject.id,
            p.method,
            p.freeTier,
            p.precision,
            p.fetchedAt,
            p.dataAsOf ?? null,
            p.notes ?? [],
          ],
        );
      });
    },

    async allow(provider, estimate) {
      const since = monthStartUtc(clock());
      return withTenant(async (db) => {
        const binding = (
          await db.query(
            "select mode, monthly_usd_cap, per_run_usd_cap from sv_provider_bindings where workspace_id = $1 and category = $2",
            [workspaceId, provider.category],
          )
        ).rows[0];
        if (binding === undefined) return false;
        const cost = estimate.estCostUsd;
        if (cost !== undefined && (!Number.isFinite(cost) || cost < 0)) return false;
        if (!Number.isFinite(estimate.units) || estimate.units < 0) return false;

        if (binding.mode === "free") {
          if (cost !== undefined && cost > 0) return false;
        } else {
          if (cost === undefined) return false;
          if (cost > num(binding.per_run_usd_cap)) return false;
          const spent = (
            await db.query(
              `select coalesce(sum(u.est_cost_usd), 0) as spent
                 from sv_provider_usage u
                 join sv_data_providers p on p.id = u.provider_id
                where u.workspace_id = $1 and p.category = $2 and u.occurred_at >= $3`,
              [workspaceId, provider.category, since],
            )
          ).rows[0];
          if (num(spent?.spent) + cost > num(binding.monthly_usd_cap)) return false;
        }

        const limit = options.unitLimits?.[provider.id];
        if (limit !== undefined) {
          const used = (
            await db.query(
              `select coalesce(sum(units), 0) as used from sv_provider_usage
                where workspace_id = $1 and provider_id = $2 and occurred_at >= $3`,
              [workspaceId, provider.id, since],
            )
          ).rows[0];
          if (num(used?.used) + estimate.units > limit) return false;
        }
        return true;
      });
    },
  };
}
