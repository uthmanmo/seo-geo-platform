// Customer usage view, read side (docs/architecture/usage-view-design-2026-12-09.md). Read-only: no
// writes, no lock. Same bucket rule as Ledger.expirePeriod: usage draws the monthly allowance first,
// credits that were bought are kept. Nothing here shows an engine, model or provider.
import { withSystemWorkspace } from "@seo-geo/tenancy";
import type pg from "pg";
import { LedgerError } from "./errors.ts";
import type { PlanAllowances } from "./monthly.ts";

export type UsageAction = "audit" | "ai_check" | "other";
export type UsageStatus = "charged" | "returned" | "partly_returned" | "held";
export type UsageItemType = "plan_credits" | "purchase" | "adjust" | "expiry" | "action";

export interface UsageItem {
  id: string;
  at: string;
  type: UsageItemType;
  action?: UsageAction;
  /** Signed credits: positive adds, negative uses. */
  change: number;
  status?: UsageStatus;
}

export interface UsageByAction {
  action: UsageAction;
  used: number;
  returned: number;
}

export interface UsageSummary {
  period: string;
  /** ISO time of the first moment of the next period (UTC). Plan credits left end then. */
  resetsAt: string;
  balance: number;
  /** Credits held by actions that are still running. Not part of the balance. */
  held: number;
  allowance: { granted: number; used: number; remaining: number } | null;
  /** Credits that are not part of this month's allowance. They never expire. */
  keptCredits: number;
  byAction: UsageByAction[];
  /** The plan stored on the workspace (migration 0030). Always set. */
  plan: string;
  history: UsageItem[];
}

const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
const HISTORY_LIMIT = 50;
const ROW_WINDOW = 300;

function nextPeriodStart(period: string): Date {
  const y = Number(period.slice(0, 4));
  const m = Number(period.slice(5, 7));
  return new Date(Date.UTC(m === 12 ? y + 1 : y, m === 12 ? 0 : m, 1));
}

function actionOf(prefix: string | null): UsageAction {
  if (prefix === "audit-run") return "audit";
  if (prefix === "check") return "ai_check";
  return "other";
}

/** Not used any more: the plan is stored on the workspace (0030). Kept, with its tests, so nothing is deleted. */
export function planFromGrant(
  granted: number | undefined,
  allowances: PlanAllowances,
): string | null {
  if (granted === undefined) return null;
  const hits = Object.entries(allowances).filter(([, v]) => v === granted);
  const only = hits.length === 1 ? hits[0] : undefined;
  return only === undefined ? null : only[0];
}

interface LedgerRow {
  id: string;
  kind: string;
  amount: string;
  reservation_id: string | null;
  created_at: Date;
  action_prefix: string | null;
  res_status: string | null;
}

export async function readUsage(
  pool: pg.Pool,
  workspaceId: string,
  input: {
    period: string;
    /** Ignored since the plan is stored (0030). Kept so older callers still compile. */
    allowances?: PlanAllowances;
  },
): Promise<UsageSummary> {
  if (!PERIOD.test(input.period)) throw new LedgerError("invalid_key");
  const start = new Date(`${input.period}-01T00:00:00Z`);
  const end = nextPeriodStart(input.period);
  return withSystemWorkspace(pool, workspaceId, async (c) => {
    const planRow = await c.query<{ plan: string }>("select plan from workspaces where id = $1", [
      workspaceId,
    ]);
    const plan = planRow.rows[0]?.plan;
    if (plan === undefined) throw new LedgerError("invalid_key");
    const bal = await c.query<{ b: string }>("select credit_balance($1)::text as b", [workspaceId]);
    const balance = Number(bal.rows[0]?.b ?? "0");
    const heldRes = await c.query<{ t: string }>(
      "select coalesce(sum(amount), 0)::text as t from credit_reservations where workspace_id = $1 and status = 'held'",
      [workspaceId],
    );
    const held = Number(heldRes.rows[0]?.t ?? "0");

    const g = await c.query<{ amount: string; created_at: Date }>(
      "select amount::text, created_at from credit_ledger where workspace_id = $1 and kind = 'grant' and idempotency_key = $2",
      [workspaceId, `monthly:${input.period}:grant`],
    );
    const grant = g.rows[0];
    let allowance: UsageSummary["allowance"] = null;
    let left = 0;
    if (grant !== undefined) {
      const granted = Number(grant.amount);
      const spentRes = await c.query<{ spent: string }>(
        `select coalesce(-sum(amount), 0)::text as spent from credit_ledger
          where workspace_id = $1 and kind in ('reserve', 'release', 'refund') and created_at >= $2`,
        [workspaceId, grant.created_at],
      );
      const spent = Math.max(0, Number(spentRes.rows[0]?.spent ?? "0"));
      left = Math.min(Math.max(0, granted - spent), balance);
      allowance = { granted, used: Math.min(granted, spent), remaining: left };
    }

    const by = await c.query<{ prefix: string | null; used: string; returned: string }>(
      `select a.prefix,
              coalesce(sum(case when l.kind = 'reserve' then -l.amount else 0 end), 0)::text as used,
              coalesce(sum(case when l.kind in ('release', 'refund') then l.amount else 0 end), 0)::text as returned
         from credit_ledger l
         join (select reservation_id, split_part(idempotency_key, ':', 1) as prefix
                 from credit_ledger where workspace_id = $1 and kind = 'reserve') a
           on a.reservation_id = l.reservation_id
        where l.workspace_id = $1 and l.kind in ('reserve', 'release', 'refund')
          and l.created_at >= $2 and l.created_at < $3
        group by a.prefix`,
      [workspaceId, start, end],
    );
    const merged = new Map<UsageAction, UsageByAction>();
    for (const r of by.rows) {
      const action = actionOf(r.prefix);
      const prev = merged.get(action) ?? { action, used: 0, returned: 0 };
      merged.set(action, {
        action,
        used: prev.used + Number(r.used),
        returned: prev.returned + Number(r.returned),
      });
    }

    const rows = await c.query<LedgerRow>(
      `select l.id, l.kind, l.amount::text, l.reservation_id, l.created_at,
              (select split_part(k.idempotency_key, ':', 1) from credit_ledger k
                where k.reservation_id = l.reservation_id and k.kind = 'reserve' limit 1) as action_prefix,
              r.status as res_status
         from credit_ledger l left join credit_reservations r on r.id = l.reservation_id
        where l.workspace_id = $1
        order by l.created_at desc, l.id desc limit $2`,
      [workspaceId, ROW_WINDOW],
    );
    const items: UsageItem[] = [];
    const folded = new Map<string, { item: UsageItem; reserved: number; returned: number }>();
    for (const r of rows.rows) {
      const amount = Number(r.amount);
      const at = r.created_at.toISOString();
      if (r.kind === "commit") continue;
      if (r.reservation_id === null) {
        const type: UsageItemType | null =
          r.kind === "grant"
            ? "plan_credits"
            : r.kind === "purchase"
              ? "purchase"
              : r.kind === "adjust"
                ? "adjust"
                : r.kind === "period_expiry"
                  ? "expiry"
                  : null;
        if (type !== null) items.push({ id: r.id, at, type, change: amount });
        continue;
      }
      let f = folded.get(r.reservation_id);
      if (f === undefined) {
        f = {
          item: {
            id: r.reservation_id,
            at,
            type: "action",
            action: actionOf(r.action_prefix),
            change: 0,
          },
          reserved: 0,
          returned: 0,
        };
        folded.set(r.reservation_id, f);
        items.push(f.item);
      }
      if (r.kind === "reserve") {
        f.reserved += -amount;
        f.item.at = at;
      } else f.returned += amount;
      f.item.change = -(f.reserved - f.returned);
      const held = r.res_status === "held";
      f.item.status = held
        ? "held"
        : f.returned === 0
          ? "charged"
          : f.reserved - f.returned <= 0
            ? "returned"
            : "partly_returned";
    }
    items.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));

    return {
      period: input.period,
      resetsAt: end.toISOString(),
      balance,
      held,
      allowance,
      keptCredits: Math.max(0, balance - left),
      byAction: [...merged.values()],
      plan,
      history: items.slice(0, HISTORY_LIMIT),
    };
  });
}
