import { randomUUID } from "node:crypto";
import {
  readLedgerConfig,
  reservationExpiryMinutes,
  type LedgerConfig,
} from "@seo-geo/config/ledger";
import { isUuid, withSystemWorkspace } from "@seo-geo/tenancy";
import type pg from "pg";
import { LedgerError } from "./errors.ts";

/** Keys are 1 to 190 characters from a safe set. "#" is reserved for keys the ledger derives itself. */
const KEY = /^[A-Za-z0-9:_.-]{1,190}$/;

export type LedgerKind =
  "grant" | "purchase" | "reserve" | "commit" | "release" | "refund" | "adjust" | "period_expiry";

interface Row {
  id: string;
  kind: string;
  amount: string;
  reservation_id: string | null;
  meta: { fp?: string; actual?: number };
}

export interface LedgerDeps {
  pool: pg.Pool;
  config?: LedgerConfig;
}

export interface Operation {
  /** Replay of an earlier identical request: nothing new was written. */
  replay: boolean;
}

function fingerprint(parts: Record<string, string | number | boolean | null>): string {
  return JSON.stringify(parts);
}

/** "2026-12" gives "2027-01". Throws invalid_key for anything that is not a YYYY-MM period. */
function nextPeriod(period: string): string {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(period);
  if (m === null) throw new LedgerError("invalid_key");
  const y = Number(m[1]);
  const mo = Number(m[2]);
  return mo === 12 ? `${String(y + 1)}-01` : `${String(y)}-${String(mo + 1).padStart(2, "0")}`;
}

export class Ledger {
  private readonly config: LedgerConfig;

  constructor(private readonly deps: LedgerDeps) {
    this.config = deps.config ?? readLedgerConfig();
  }

  private checkKey(key: unknown): string {
    if (typeof key !== "string" || !KEY.test(key)) throw new LedgerError("invalid_key");
    return key;
  }

  private checkAmount(amount: unknown): number {
    if (
      typeof amount !== "number" ||
      !Number.isSafeInteger(amount) ||
      amount < 1 ||
      amount > this.config.maxAmountPerOperation
    ) {
      throw new LedgerError("invalid_amount");
    }
    return amount;
  }

  /** One transaction per operation, serialized per workspace by an advisory lock taken first. */
  private async tx<T>(workspaceId: string, fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
    return withSystemWorkspace(this.deps.pool, workspaceId, async (c) => {
      await c.query("select pg_advisory_xact_lock(hashtextextended('credits:' || $1::text, 0))", [
        workspaceId,
      ]);
      return fn(c);
    });
  }

  private async existing(
    c: pg.PoolClient,
    workspaceId: string,
    key: string,
  ): Promise<Row | undefined> {
    const res = await c.query<Row>(
      "select id, kind, amount::text, reservation_id, meta from credit_ledger where workspace_id = $1 and idempotency_key = $2",
      [workspaceId, key],
    );
    return res.rows[0];
  }

  private async insert(
    c: pg.PoolClient,
    workspaceId: string,
    kind: LedgerKind,
    amount: number,
    key: string,
    reservationId: string | null,
    fp: string,
    extra: { reason?: string; meta?: Record<string, unknown> } = {},
  ): Promise<void> {
    await c.query(
      `insert into credit_ledger (id, workspace_id, kind, amount, reservation_id, idempotency_key, reason, meta)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        randomUUID(),
        workspaceId,
        kind,
        amount,
        reservationId,
        key,
        extra.reason ?? null,
        JSON.stringify({ ...extra.meta, fp }),
      ],
    );
  }

  private async balanceIn(c: pg.PoolClient, workspaceId: string): Promise<number> {
    const res = await c.query<{ b: string }>("select credit_balance($1)::text as b", [workspaceId]);
    return Number(res.rows[0]?.b ?? "0");
  }

  private sameOrConflict(row: Row, fp: string): void {
    if (row.meta.fp !== fp) throw new LedgerError("idempotency_conflict");
  }

  async balance(workspaceId: string): Promise<number> {
    if (!isUuid(workspaceId)) throw new LedgerError("reservation_not_found");
    return withSystemWorkspace(this.deps.pool, workspaceId, (c) => this.balanceIn(c, workspaceId));
  }

  /** Credits held by reservations that are still open (shown next to the balance). */
  async reservedTotal(workspaceId: string): Promise<number> {
    return withSystemWorkspace(this.deps.pool, workspaceId, async (c) => {
      const res = await c.query<{ t: string }>(
        "select coalesce(sum(amount), 0)::text as t from credit_reservations where workspace_id = $1 and status = 'held'",
        [workspaceId],
      );
      return Number(res.rows[0]?.t ?? "0");
    });
  }

  private async single(
    kind: "grant" | "purchase" | "adjust",
    workspaceId: string,
    input: { amount: number; key: string; actorUserId: string; reason?: string },
  ): Promise<Operation> {
    const amount = this.checkAmount(input.amount);
    const key = this.checkKey(input.key);
    const reason = input.reason?.trim();
    if (kind === "adjust" && (reason === undefined || reason.length === 0))
      throw new LedgerError("reason_required");
    if (!isUuid(input.actorUserId)) throw new LedgerError("invalid_key");
    const fp = fingerprint({ kind, amount, actor: input.actorUserId });
    return this.tx(workspaceId, async (c) => {
      const prior = await this.existing(c, workspaceId, key);
      if (prior !== undefined) {
        this.sameOrConflict(prior, fp);
        return { replay: true };
      }
      await this.insert(
        c,
        workspaceId,
        kind,
        amount,
        key,
        null,
        fp,
        reason === undefined ? {} : { reason },
      );
      await c.query(
        "insert into audit_log (workspace_id, actor_user_id, action, target_type, target_id, meta) values ($1, $2, $3, 'credit_ledger', $4, $5)",
        [
          workspaceId,
          input.actorUserId,
          `credits.${kind}`,
          key,
          JSON.stringify({ amount, ...(reason === undefined ? {} : { reason }) }),
        ],
      );
      return { replay: false };
    });
  }

  grant(
    workspaceId: string,
    input: { amount: number; key: string; actorUserId: string; reason?: string },
  ): Promise<Operation> {
    return this.single("grant", workspaceId, input);
  }
  purchase(
    workspaceId: string,
    input: { amount: number; key: string; actorUserId: string; reason?: string },
  ): Promise<Operation> {
    return this.single("purchase", workspaceId, input);
  }
  /** Positive corrections only. A reason is required. */
  adjust(
    workspaceId: string,
    input: { amount: number; key: string; actorUserId: string; reason: string },
  ): Promise<Operation> {
    return this.single("adjust", workspaceId, input);
  }

  /**
   * Month-end expiry, bucket model (owner decision Dec 8, 19:58): the monthly allowance bucket
   * expires, credits bought (purchase) never do, and usage draws from the allowance first.
   * The allowance bucket left at period end is derived from the ledger, never stored:
   *   left = grant(period) - spent in the period window, floored at 0,
   * where spent = -(sum of reserve, release and refund rows) from that grant's row up to the next
   * period's grant row (or now). The expired amount is min(left, balance), so the balance never goes
   * below 0, held reservations are untouched (already out of the balance) and purchased credits only
   * go down by what usage took after the allowance was used up. One expiry per workspace and
   * period (replay writes nothing); no grant for the period, or nothing left, writes no row.
   * Run it after the period ends and before the next period's grant.
   */
  async expirePeriod(
    workspaceId: string,
    input: { period: string; actorUserId: string },
  ): Promise<{ replay: boolean; expired: number }> {
    const next = nextPeriod(input.period);
    if (!isUuid(input.actorUserId)) throw new LedgerError("invalid_key");
    const key = `monthly:${input.period}:expiry`;
    const fp = fingerprint({
      kind: "period_expiry",
      period: input.period,
      actor: input.actorUserId,
    });
    return this.tx(workspaceId, async (c) => {
      const prior = await this.existing(c, workspaceId, key);
      if (prior !== undefined) {
        this.sameOrConflict(prior, fp);
        return { replay: true, expired: Math.abs(Number(prior.amount)) };
      }
      const g = await c.query<{ amount: string; created_at: Date }>(
        "select amount::text, created_at from credit_ledger where workspace_id = $1 and kind = 'grant' and idempotency_key = $2",
        [workspaceId, `monthly:${input.period}:grant`],
      );
      const grant = g.rows[0];
      if (grant === undefined) return { replay: false, expired: 0 };
      const spentRes = await c.query<{ spent: string }>(
        `select coalesce(-sum(amount), 0)::text as spent
           from credit_ledger
          where workspace_id = $1 and kind in ('reserve', 'release', 'refund')
            and created_at >= $2
            and created_at < coalesce(
              (select created_at from credit_ledger where workspace_id = $1 and kind = 'grant' and idempotency_key = $3),
              'infinity'::timestamptz)`,
        [workspaceId, grant.created_at, `monthly:${next}:grant`],
      );
      const left = Math.max(0, Number(grant.amount) - Number(spentRes.rows[0]?.spent ?? "0"));
      const amount = Math.min(left, await this.balanceIn(c, workspaceId));
      if (amount <= 0) return { replay: false, expired: 0 };
      const reason = `period ${input.period} ended, unused allowance expires (no rollover; purchased credits are kept)`;
      await this.insert(c, workspaceId, "period_expiry", -amount, key, null, fp, {
        reason,
        meta: { period: input.period },
      });
      await c.query(
        "insert into audit_log (workspace_id, actor_user_id, action, target_type, target_id, meta) values ($1, $2, 'credits.period_expiry', 'credit_ledger', $3, $4)",
        [workspaceId, input.actorUserId, key, JSON.stringify({ amount, period: input.period })],
      );
      return { replay: false, expired: amount };
    });
  }

  async reserve(
    workspaceId: string,
    input: { amount: number; key: string; expiresInMinutes?: number },
  ): Promise<Operation & { reservationId: string }> {
    const amount = this.checkAmount(input.amount);
    const key = this.checkKey(input.key);
    let minutes: number;
    try {
      minutes = reservationExpiryMinutes(this.config, input.expiresInMinutes);
    } catch {
      throw new LedgerError("invalid_expiry");
    }
    const fp = fingerprint({ kind: "reserve", amount });
    return this.tx(workspaceId, async (c) => {
      const prior = await this.existing(c, workspaceId, key);
      if (prior !== undefined) {
        this.sameOrConflict(prior, fp);
        return { replay: true, reservationId: prior.reservation_id ?? "" };
      }
      if ((await this.balanceIn(c, workspaceId)) < amount)
        throw new LedgerError("insufficient_credits");
      const reservationId = randomUUID();
      await c.query(
        `insert into credit_reservations (id, workspace_id, amount, status, expires_at)
         values ($1, $2, $3, 'held', now() + make_interval(mins => $4))`,
        [reservationId, workspaceId, amount, minutes],
      );
      await this.insert(c, workspaceId, "reserve", -amount, key, reservationId, fp);
      return { replay: false, reservationId };
    });
  }

  private async heldReservation(
    c: pg.PoolClient,
    workspaceId: string,
    reservationId: string,
  ): Promise<{ amount: number; status: string; expired: boolean }> {
    if (!isUuid(reservationId)) throw new LedgerError("reservation_not_found");
    const res = await c.query<{ amount: string; status: string; expired: boolean }>(
      "select amount::text, status, expires_at <= now() as expired from credit_reservations where id = $1 and workspace_id = $2 for update",
      [reservationId, workspaceId],
    );
    const row = res.rows[0];
    if (row === undefined) throw new LedgerError("reservation_not_found");
    return { amount: Number(row.amount), status: row.status, expired: row.expired };
  }

  private async finish(
    c: pg.PoolClient,
    workspaceId: string,
    reservationId: string,
    status: "committed" | "released" | "expired",
  ): Promise<void> {
    const res = await c.query(
      "update credit_reservations set status = $3, finalized_at = now() where id = $1 and workspace_id = $2 and status = 'held'",
      [reservationId, workspaceId, status],
    );
    if (res.rowCount !== 1) throw new LedgerError("reservation_not_held");
  }

  /** Final charge is `actual` (0 to the reserved amount). Any difference is released in the same transaction. */
  async commit(
    workspaceId: string,
    reservationId: string,
    actual: number,
    key: string,
  ): Promise<Operation> {
    this.checkKey(key);
    if (typeof actual !== "number" || !Number.isSafeInteger(actual) || actual < 0)
      throw new LedgerError("invalid_amount");
    const fp = fingerprint({ kind: "commit", reservation: reservationId, actual });
    return this.tx(workspaceId, async (c) => {
      const prior = await this.existing(c, workspaceId, key);
      if (prior !== undefined) {
        this.sameOrConflict(prior, fp);
        return { replay: true };
      }
      const r = await this.heldReservation(c, workspaceId, reservationId);
      if (r.status !== "held") throw new LedgerError("reservation_not_held");
      if (actual > r.amount) throw new LedgerError("invalid_amount");
      await this.finish(c, workspaceId, reservationId, "committed");
      await this.insert(c, workspaceId, "commit", 0, key, reservationId, fp, { meta: { actual } });
      if (actual < r.amount) {
        await this.insert(
          c,
          workspaceId,
          "release",
          r.amount - actual,
          `${key}#release`,
          reservationId,
          fingerprint({ kind: "release", reservation: reservationId, derived: key }),
        );
      }
      return { replay: false };
    });
  }

  async release(workspaceId: string, reservationId: string, key: string): Promise<Operation> {
    this.checkKey(key);
    const fp = fingerprint({ kind: "release", reservation: reservationId });
    return this.tx(workspaceId, async (c) => {
      const prior = await this.existing(c, workspaceId, key);
      if (prior !== undefined) {
        this.sameOrConflict(prior, fp);
        return { replay: true };
      }
      const r = await this.heldReservation(c, workspaceId, reservationId);
      if (r.status !== "held") throw new LedgerError("reservation_not_held");
      await this.finish(c, workspaceId, reservationId, "released");
      await this.insert(c, workspaceId, "release", r.amount, key, reservationId, fp);
      return { replay: false };
    });
  }

  /** Releases one overdue reservation. Key is derived, so a re-run job cannot release twice. */
  async expire(workspaceId: string, reservationId: string): Promise<Operation> {
    if (!isUuid(reservationId)) throw new LedgerError("reservation_not_found");
    const key = `expire:${reservationId}`;
    const fp = fingerprint({ kind: "release", reservation: reservationId, expire: true });
    return this.tx(workspaceId, async (c) => {
      const prior = await this.existing(c, workspaceId, key);
      if (prior !== undefined) {
        this.sameOrConflict(prior, fp);
        return { replay: true };
      }
      const r = await this.heldReservation(c, workspaceId, reservationId);
      if (r.status !== "held") throw new LedgerError("reservation_not_held");
      if (!r.expired) throw new LedgerError("not_expired");
      await this.finish(c, workspaceId, reservationId, "expired");
      await this.insert(c, workspaceId, "release", r.amount, key, reservationId, fp);
      return { replay: false };
    });
  }

  /** The expiry job body. Returns how many reservations this run expired. */
  async expireStale(limit: number): Promise<{ expired: number; skipped: number }> {
    const found = await this.deps.pool.query<{ workspace_id: string; reservation_id: string }>(
      "select workspace_id, reservation_id from ledger_expired_reservations($1)",
      [limit],
    );
    let expired = 0;
    let skipped = 0;
    for (const row of found.rows) {
      try {
        const r = await this.expire(row.workspace_id, row.reservation_id);
        if (r.replay) skipped += 1;
        else expired += 1;
      } catch (error) {
        // Someone committed or released it first: not an error for the job.
        if (
          error instanceof LedgerError &&
          (error.code === "reservation_not_held" || error.code === "not_expired")
        )
          skipped += 1;
        else throw error;
      }
    }
    return { expired, skipped };
  }

  /** Returns credits after a commit. The total refunded can never pass what was charged. */
  async refund(
    workspaceId: string,
    reservationId: string,
    amount: number,
    key: string,
  ): Promise<Operation> {
    const amt = this.checkAmount(amount);
    this.checkKey(key);
    const fp = fingerprint({ kind: "refund", reservation: reservationId, amount: amt });
    return this.tx(workspaceId, async (c) => {
      const prior = await this.existing(c, workspaceId, key);
      if (prior !== undefined) {
        this.sameOrConflict(prior, fp);
        return { replay: true };
      }
      const r = await this.heldReservation(c, workspaceId, reservationId);
      if (r.status !== "committed") throw new LedgerError("reservation_not_committed");
      const sums = await c.query<{ charged: string | null; refunded: string }>(
        `select (select (meta->>'actual')::bigint from credit_ledger where workspace_id = $1 and reservation_id = $2 and kind = 'commit') as charged,
                (select coalesce(sum(amount), 0) from credit_ledger where workspace_id = $1 and reservation_id = $2 and kind = 'refund')::text as refunded`,
        [workspaceId, reservationId],
      );
      const charged = Number(sums.rows[0]?.charged ?? "0");
      const refunded = Number(sums.rows[0]?.refunded ?? "0");
      if (amt > charged - refunded) throw new LedgerError("refund_exceeds_charge");
      await this.insert(c, workspaceId, "refund", amt, key, reservationId, fp);
      return { replay: false };
    });
  }
}
