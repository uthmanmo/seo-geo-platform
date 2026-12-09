import {
  AiQuota,
  Ledger,
  readPlanAllowances,
  readUsage,
  type UsageSummary,
} from "@seo-geo/credits";
import { getPool } from "./db-pool";

let ledger: Ledger | undefined;

/** Process-wide ledger, built lazily so a build or prerender never opens the database. */
export function getLedger(): Ledger {
  ledger ??= new Ledger({ pool: getPool() });
  return ledger;
}

export interface TrackingQuotaView {
  prompts: { used: number; limit: number };
  engines: { used: number; limit: number };
}

export interface UsagePayload {
  summary: UsageSummary;
  /** null: the plan is unknown or has no quota entry, so the block is hidden. "none": the plan has no tracking. */
  tracking: TrackingQuotaView | "none" | null;
  /** Manual AI checks this month against the plan cap. null: unknown plan, no cap, or no AI checks. */
  checks: { used: number; limit: number } | null;
}

/**
 * Everything the usage view shows, for a workspace the caller has already proven membership of.
 * The plan is matched from this month's grant amount (a stop-gap until billing stores it).
 */
export async function getUsage(workspaceId: string, now: Date = new Date()): Promise<UsagePayload> {
  const period = now.toISOString().slice(0, 7);
  const pool = getPool();
  const summary = await readUsage(pool, workspaceId, {
    period,
    allowances: readPlanAllowances(process.env),
  });
  let tracking: UsagePayload["tracking"] = null;
  if (summary.plan !== null) {
    const quota = new AiQuota({ pool });
    try {
      const limits = quota.limitsFor(summary.plan);
      if (limits.prompts === 0) tracking = "none";
      else {
        const used = await quota.usage(workspaceId, summary.plan, period);
        tracking = {
          prompts: { used: used.prompts, limit: limits.prompts },
          engines: { used: used.engines, limit: limits.engines },
        };
      }
    } catch {
      tracking = null;
    }
  }
  let checks: UsagePayload["checks"] = null;
  if (summary.plan !== null) {
    try {
      const u = await new AiQuota({ pool }).checkUsage(workspaceId, summary.plan, period);
      if (u.limit !== null && u.limit > 0) checks = { used: u.used, limit: u.limit };
    } catch {
      checks = null;
    }
  }
  return { summary, tracking, checks };
}
