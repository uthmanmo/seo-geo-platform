// ADR-016 slice 4: plan quota for scheduled AI tracking (no credit debit). See
// docs/architecture/ai-quota-metering-research-and-design-2026-12-09.md. Not wired to a scheduler,
// an engine or any UI. Counters are derived from the append-only ai_tracking_runs log.
import { randomUUID } from "node:crypto";
import {
  readAiQuotaConfig,
  type AiQuotaConfig,
  type AiQuotaLimits,
} from "@seo-geo/config/ai-quota";
import { isUuid, withSystemWorkspace } from "@seo-geo/tenancy";
import type pg from "pg";

export type AiQuotaErrorCode = "invalid_input" | "idempotency_conflict" | "run_not_found";

export class AiQuotaError extends Error {
  readonly code: AiQuotaErrorCode;
  constructor(code: AiQuotaErrorCode) {
    super(code);
    this.name = "AiQuotaError";
    this.code = code;
  }
}

export type ClaimRefusal =
  "plan_has_no_tracking" | "already_counted_this_week" | "prompt_limit" | "engine_limit";

export type ClaimResult =
  | { status: "counted"; runId: string; period: string; week: string }
  | { status: "replay"; runId: string; period: string; week: string }
  | { status: "refused"; reason: ClaimRefusal };

export interface AiQuotaUsage {
  period: string;
  limits: AiQuotaLimits;
  runs: number;
  prompts: number;
  engines: number;
}

const KEY = /^[A-Za-z0-9:_.-]{1,190}$/;
const ENGINE = /^[A-Za-z0-9:_.-]{1,60}$/;
const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
const MS_PER_DAY = 86_400_000;
const DAYS_PER_WEEK = 7;
const THURSDAY = 4;

function pad(n: number, width: number): string {
  return String(n).padStart(width, "0");
}

/** ISO week of a date (UTC) and the quota period: the calendar month of that week's Monday. */
export function weekOf(at: Date): { week: string; period: string } {
  if (!(at instanceof Date) || Number.isNaN(at.getTime())) throw new AiQuotaError("invalid_input");
  const day = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()));
  const dow = day.getUTCDay() === 0 ? DAYS_PER_WEEK : day.getUTCDay();
  const monday = new Date(day.getTime() - (dow - 1) * MS_PER_DAY);
  const thursday = new Date(day.getTime() + (THURSDAY - dow) * MS_PER_DAY);
  const isoYear = thursday.getUTCFullYear();
  const jan1 = Date.UTC(isoYear, 0, 1);
  const weekNo = Math.floor((thursday.getTime() - jan1) / MS_PER_DAY / DAYS_PER_WEEK) + 1;
  return {
    week: `${String(isoYear)}-W${pad(weekNo, 2)}`,
    period: `${String(monday.getUTCFullYear())}-${pad(monday.getUTCMonth() + 1, 2)}`,
  };
}

interface RunRow {
  id: string;
  period: string;
  week: string;
  prompt_id: string;
  engine: string;
}

export interface AiQuotaDeps {
  pool: pg.Pool;
  config?: AiQuotaConfig;
}

export class AiQuota {
  private readonly config: AiQuotaConfig;

  constructor(private readonly deps: AiQuotaDeps) {
    this.config = deps.config ?? readAiQuotaConfig();
  }

  limitsFor(plan: string): AiQuotaLimits {
    const l = Object.hasOwn(this.config.plans, plan) ? this.config.plans[plan] : undefined;
    if (l === undefined) throw new AiQuotaError("invalid_input");
    return l;
  }

  /** Same lock family as the credit ledger, so quota and credit operations of one workspace never interleave. */
  private tx<T>(workspaceId: string, fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
    if (!isUuid(workspaceId)) throw new AiQuotaError("invalid_input");
    return withSystemWorkspace(this.deps.pool, workspaceId, async (c) => {
      await c.query("select pg_advisory_xact_lock(hashtextextended('credits:' || $1::text, 0))", [
        workspaceId,
      ]);
      return fn(c);
    });
  }

  /**
   * Claim one weekly sample of one slot (a prompt on an engine). Hard limits, no overage. Same key and same
   * content is a replay and writes nothing; same key and other content is idempotency_conflict.
   * A refusal spends nothing and writes nothing.
   */
  async claim(
    workspaceId: string,
    input: { plan: string; promptId: string; engine: string; at: Date; key: string },
  ): Promise<ClaimResult> {
    if (!KEY.test(input.key) || !ENGINE.test(input.engine) || !isUuid(input.promptId))
      throw new AiQuotaError("invalid_input");
    const limits = this.limitsFor(input.plan);
    const { week, period } = weekOf(input.at);
    return this.tx(workspaceId, async (c) => {
      const prior = await c.query<RunRow & { kind: string }>(
        "select id, kind, period, week, prompt_id, engine from ai_tracking_runs where workspace_id = $1 and idempotency_key = $2",
        [workspaceId, input.key],
      );
      const p = prior.rows[0];
      if (p !== undefined) {
        if (
          p.kind !== "count" ||
          p.week !== week ||
          p.prompt_id !== input.promptId ||
          p.engine !== input.engine
        )
          throw new AiQuotaError("idempotency_conflict");
        return { status: "replay", runId: p.id, period: p.period, week: p.week };
      }
      if (limits.prompts === 0) return { status: "refused", reason: "plan_has_no_tracking" };
      const active = await c.query<{ prompt_id: string; engine: string; week: string }>(
        `select prompt_id, engine, week from ai_tracking_runs r
          where workspace_id = $1 and kind = 'count' and period = $2
            and not exists (select 1 from ai_tracking_runs v where v.void_of = r.id)`,
        [workspaceId, period],
      );
      if (
        active.rows.some(
          (r) => r.prompt_id === input.promptId && r.engine === input.engine && r.week === week,
        )
      )
        return { status: "refused", reason: "already_counted_this_week" };
      const prompts = new Set(active.rows.map((r) => r.prompt_id));
      const engines = new Set(active.rows.map((r) => r.engine));
      if (!prompts.has(input.promptId) && prompts.size >= limits.prompts)
        return { status: "refused", reason: "prompt_limit" };
      if (!engines.has(input.engine) && engines.size >= limits.engines)
        return { status: "refused", reason: "engine_limit" };
      const runId = randomUUID();
      await c.query(
        `insert into ai_tracking_runs (id, workspace_id, kind, period, week, prompt_id, engine, idempotency_key)
         values ($1, $2, 'count', $3, $4, $5, $6, $7)`,
        [runId, workspaceId, period, week, input.promptId, input.engine, input.key],
      );
      return { status: "counted", runId, period, week };
    });
  }

  /**
   * Failed-run refund: undo a counted run so the slot is free again that week. Nothing was debited from
   * credits, so there is nothing else to refund. Idempotent per key; a run that is already voided
   * (by any key) is a replay.
   */
  async void(
    workspaceId: string,
    input: { runId: string; key: string; reason: string },
  ): Promise<{ replay: boolean }> {
    const reason = input.reason.trim();
    if (!KEY.test(input.key) || !isUuid(input.runId) || reason.length === 0)
      throw new AiQuotaError("invalid_input");
    return this.tx(workspaceId, async (c) => {
      const prior = await c.query<{ kind: string; void_of: string | null }>(
        "select kind, void_of from ai_tracking_runs where workspace_id = $1 and idempotency_key = $2",
        [workspaceId, input.key],
      );
      const p = prior.rows[0];
      if (p !== undefined) {
        if (p.kind !== "void" || p.void_of !== input.runId)
          throw new AiQuotaError("idempotency_conflict");
        return { replay: true };
      }
      const run = await c.query<RunRow>(
        "select id, period, week, prompt_id, engine from ai_tracking_runs where workspace_id = $1 and id = $2 and kind = 'count'",
        [workspaceId, input.runId],
      );
      const r = run.rows[0];
      if (r === undefined) throw new AiQuotaError("run_not_found");
      const voided = await c.query(
        "select 1 from ai_tracking_runs where workspace_id = $1 and void_of = $2",
        [workspaceId, input.runId],
      );
      if (voided.rowCount !== 0) return { replay: true };
      await c.query(
        `insert into ai_tracking_runs (workspace_id, kind, period, week, prompt_id, engine, idempotency_key, void_of, reason)
         values ($1, 'void', $2, $3, $4, $5, $6, $7, $8)`,
        [workspaceId, r.period, r.week, r.prompt_id, r.engine, input.key, input.runId, reason],
      );
      return { replay: false };
    });
  }

  /** Derived counters for a period like 2026-12: counted runs without a void row. For a future usage line. */
  async usage(workspaceId: string, plan: string, period: string): Promise<AiQuotaUsage> {
    if (!PERIOD.test(period)) throw new AiQuotaError("invalid_input");
    const limits = this.limitsFor(plan);
    return withSystemWorkspace(this.deps.pool, workspaceId, async (c) => {
      const res = await c.query<{ runs: string; prompts: string; engines: string }>(
        `select count(*)::text as runs, count(distinct prompt_id)::text as prompts, count(distinct engine)::text as engines
           from ai_tracking_runs r
          where workspace_id = $1 and kind = 'count' and period = $2
            and not exists (select 1 from ai_tracking_runs v where v.void_of = r.id)`,
        [workspaceId, period],
      );
      const row = res.rows[0];
      return {
        period,
        limits,
        runs: Number(row?.runs ?? "0"),
        prompts: Number(row?.prompts ?? "0"),
        engines: Number(row?.engines ?? "0"),
      };
    });
  }

  /**
   * Manual AI checks in a calendar month (UTC) like 2026-12, against the plan cap. A check counts when its
   * reservation is held or committed: one that was released in full or expired cost nothing and does not count.
   * `limit` is null when the plan has no cap.
   */
  async checkUsage(
    workspaceId: string,
    plan: string,
    period: string,
    checkId?: string,
  ): Promise<{ period: string; used: number; limit: number | null; counted?: boolean }> {
    if (!PERIOD.test(period)) throw new AiQuotaError("invalid_input");
    const limit = this.limitsFor(plan).checks;
    const start = new Date(`${period}-01T00:00:00.000Z`);
    const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
    return withSystemWorkspace(this.deps.pool, workspaceId, async (c) => {
      const res = await c.query<{ n: string }>(
        `select count(*)::text as n
           from credit_ledger l
           join credit_reservations r on r.id = l.reservation_id
          where l.workspace_id = $1 and l.kind = 'reserve'
            and l.idempotency_key like 'check:%' and r.status in ('held', 'committed')
            and l.created_at >= $2 and l.created_at < $3`,
        [workspaceId, start, end],
      );
      const used = Number(res.rows[0]?.n ?? "0");
      if (checkId === undefined) return { period, used, limit };
      // Is this very check already counted (a replay)? Then it must not be refused as over the cap.
      const mine = await c.query(
        `select 1 from credit_ledger l join credit_reservations r on r.id = l.reservation_id
          where l.workspace_id = $1 and l.kind = 'reserve' and l.idempotency_key = $2
            and r.status in ('held', 'committed') and l.created_at >= $3 and l.created_at < $4`,
        [workspaceId, `check:${checkId}:reserve`, start, end],
      );
      return { period, used, limit, counted: mine.rowCount !== 0 };
    });
  }
}
