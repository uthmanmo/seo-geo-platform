// Z1.4: notify-only switch trigger evaluator (ADR-009 decision 3, addendum 0.4).
// It reads policies and usage and writes ONLY rows in sv_trg_notices. It never touches bindings,
// caps or modes, so a trigger cannot switch a provider or spend money. A policy with no threshold
// never fires. Time is injected. Only TRG-USAGE has a data source today: TRG-CLIENTS, TRG-MRR,
// TRG-QUALITY and TRG-RISK need data nobody records yet, so their metrics must be passed in by a
// caller that has them (open item).
import type { Queryable } from "./sv-usage.js";

export type TrgKey = "TRG-CLIENTS" | "TRG-MRR" | "TRG-USAGE" | "TRG-QUALITY" | "TRG-RISK";

export interface Policy {
  category: string;
  triggerKey: TrgKey;
  /** null = not set: the trigger never fires. */
  threshold: number | null;
  unit: string | null;
  provisional: boolean;
  setBy: "unset" | "assistant_proposal" | "owner";
}

export interface Metric {
  triggerKey: TrgKey;
  category: string;
  observed: number;
  /** For TRG-USAGE: how many days in a row the value was at or above the threshold. */
  daysAtOrAbove?: number;
}

export interface Notice {
  triggerKey: TrgKey;
  category: string;
  observed: number;
  threshold: number;
  unit: string;
  provisional: boolean;
  setBy: "assistant_proposal" | "owner";
}

export interface EvaluateOptions {
  policies: Policy[];
  metrics: Metric[];
  /** Days in a row required per trigger (from config), e.g. { "TRG-USAGE": 7 }. Missing means 1. */
  sustainedDays?: Partial<Record<TrgKey, number>>;
}

/** Pure: which policies are breached by the given metrics. */
export function evaluateTriggers(options: EvaluateOptions): Notice[] {
  const notices: Notice[] = [];
  for (const p of options.policies) {
    if (p.threshold === null || p.unit === null || p.setBy === "unset") continue;
    const m = options.metrics.find(
      (x) => x.triggerKey === p.triggerKey && x.category === p.category,
    );
    if (m === undefined || !Number.isFinite(m.observed) || m.observed < p.threshold) continue;
    const need = options.sustainedDays?.[p.triggerKey] ?? 1;
    if (need > 1 && (m.daysAtOrAbove ?? 0) < need) continue;
    notices.push({
      triggerKey: p.triggerKey,
      category: p.category,
      observed: m.observed,
      threshold: p.threshold,
      unit: p.unit,
      provisional: p.provisional,
      setBy: p.setBy,
    });
  }
  return notices;
}

/**
 * Pure: percent of a unit limit used over a rolling window ending on each of the last `days` days.
 * `daily` maps a UTC day (YYYY-MM-DD) to the units used that day. Returns the latest percent and
 * how many days in a row (ending today) the percent was at or above `thresholdPercent`.
 */
export function usageAgainstLimit(input: {
  daily: Record<string, number>;
  limit: number;
  windowDays: number;
  days: number;
  thresholdPercent: number;
  now: Date;
}): { percent: number; daysAtOrAbove: number } {
  if (!(input.limit > 0) || input.windowDays < 1 || input.days < 1)
    return { percent: 0, daysAtOrAbove: 0 };
  const dayMs = 86_400_000;
  const endOfDay = (offset: number): number => {
    const t = Date.UTC(input.now.getUTCFullYear(), input.now.getUTCMonth(), input.now.getUTCDate());
    return t - offset * dayMs;
  };
  const percentAt = (offset: number): number => {
    const end = endOfDay(offset);
    let sum = 0;
    for (let i = 0; i < input.windowDays; i += 1) {
      const key = new Date(end - i * dayMs).toISOString().slice(0, 10);
      sum += input.daily[key] ?? 0;
    }
    return (sum / input.limit) * 100;
  };
  let run = 0;
  for (let off = 0; off < input.days; off += 1) {
    if (percentAt(off) >= input.thresholdPercent) run += 1;
    else break;
  }
  return { percent: percentAt(0), daysAtOrAbove: run };
}

export async function loadPolicies(db: Queryable): Promise<Policy[]> {
  const r = await db.query(
    "select category, trigger_key, threshold, unit, provisional, set_by from sv_provider_policies",
  );
  return r.rows.map((x) => ({
    category: String(x.category),
    triggerKey: String(x.trigger_key) as TrgKey,
    threshold: x.threshold === null ? null : Number(x.threshold),
    unit: typeof x.unit === "string" ? x.unit : null,
    provisional: Boolean(x.provisional),
    setBy: String(x.set_by) as Policy["setBy"],
  }));
}

/** Daily units per provider for the last `spanDays` UTC days, this workspace only. */
export async function dailyUnits(
  db: Queryable,
  input: { workspaceId: string; providerId: string; spanDays: number; now: Date },
): Promise<Record<string, number>> {
  const since = new Date(
    Date.UTC(input.now.getUTCFullYear(), input.now.getUTCMonth(), input.now.getUTCDate()) -
      (input.spanDays - 1) * 86_400_000,
  ).toISOString();
  const r = await db.query(
    `select to_char(occurred_at at time zone 'UTC', 'YYYY-MM-DD') as day, sum(units) as units
       from sv_provider_usage
      where workspace_id = $1 and provider_id = $2 and occurred_at >= $3
      group by 1`,
    [input.workspaceId, input.providerId, since],
  );
  const out: Record<string, number> = {};
  for (const row of r.rows) out[String(row.day)] = Number(row.units);
  return out;
}

/** Writes notices for today. One per workspace, trigger, category and day: repeats are ignored. Returns how many were new. */
export async function recordNotices(
  db: Queryable,
  input: { workspaceId: string; notices: Notice[]; now: Date },
): Promise<number> {
  let added = 0;
  const day = input.now.toISOString().slice(0, 10);
  for (const n of input.notices) {
    const r = await db.query(
      `insert into sv_trg_notices
         (workspace_id, trigger_key, category, observed, threshold, unit, provisional, set_by, notice_date, created_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       on conflict do nothing`,
      [
        input.workspaceId,
        n.triggerKey,
        n.category,
        n.observed,
        n.threshold,
        n.unit,
        n.provisional,
        n.setBy,
        day,
        input.now.toISOString(),
      ],
    );
    added += r.rowCount ?? 0;
  }
  return added;
}
