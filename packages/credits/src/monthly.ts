// Monthly credit reset (owner-approved model, Dec 8): each plan has a monthly allowance and unused
// credits do not roll over. The allowance numbers come from config, never from code, and nothing
// here is wired to payments or to a scheduler: it is a tested function the billing step will call.
import type { Ledger } from "./ledger.js";

export type PlanAllowances = Readonly<Record<string, number>>;

/** Reads `CREDITS_MONTHLY_<PLAN>` variables, e.g. CREDITS_MONTHLY_STARTER=1000. Invalid ones throw. */
export function readPlanAllowances(env: Record<string, string | undefined>): PlanAllowances {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(env)) {
    const m = /^CREDITS_MONTHLY_([A-Z][A-Z0-9_]{0,30})$/.exec(k);
    if (m === null || v === undefined) continue;
    const n = Number(v);
    if (!/^\d+$/.test(v) || !Number.isSafeInteger(n) || n < 1) throw new Error(`invalid ${k}`);
    out[(m[1] ?? "").toLowerCase()] = n;
  }
  return out;
}

/**
 * Grant the monthly allowance for a period like 2026-12. The period key makes a second run for the
 * same period a no-op. KNOWN GAP: expiring the unused balance (no rollover) needs a new ledger kind,
 * because ADR-005 forbids negative adjustments and the ledger is append-only. That is a schema
 * decision, so it is not done here: see docs/STATE.md.
 */
export async function grantMonthlyCredits(
  ledger: Ledger,
  input: {
    workspaceId: string;
    plan: string;
    period: string;
    allowances: PlanAllowances;
    actorUserId: string;
  },
): Promise<{ granted: number }> {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(input.period)) throw new Error("invalid period");
  const allowance = input.allowances[input.plan];
  if (allowance === undefined) throw new Error("unknown plan");
  const g = await ledger.grant(input.workspaceId, {
    amount: allowance,
    key: `monthly:${input.period}:grant`,
    actorUserId: input.actorUserId,
  });
  return { granted: g.replay ? 0 : allowance };
}
