// Credit-priced reports (overnight item 9), backend only and dormant. One flow: validate, reserve the
// price in the Ledger, call the injected generator once, store the report, commit. A generator failure
// releases the reservation in full and stores nothing, so a report is either stored and charged or absent
// and free. The report id is client-supplied and is the idempotency key: a repeated request returns the
// stored report without generating or charging again. The generator is a tiny structural interface, so
// this package knows no crawl, no engine and no network; tests and dry runs pass fake data in. The
// per-kind prices are UNVERIFIED product guesses (no doc sets them; the owner decides).
import { randomUUID } from "node:crypto";
import { isUuid, withSystemWorkspace } from "@seo-geo/tenancy";
import type pg from "pg";
import { Ledger } from "./ledger.ts";

/** UNVERIFIED defaults, replace when the owner decides. A kind not listed cannot be requested. */
export const DEFAULT_REPORT_PRICES: Readonly<Record<string, number>> = {
  site: 10,
  competitor: 25,
};

export type ReportParams = Record<string, unknown>;

export interface ReportRow {
  id: string;
  kind: string;
  lang: "ar" | "en";
  params: ReportParams;
  result: ReportParams;
  credits: number;
  source: "fake" | "provider";
  createdAt: Date;
}

export type ReportRefusal = "unknown_kind" | "invalid";

export type ReportOutcome =
  { ok: true; replay: boolean; report: ReportRow } | { ok: false; reason: ReportRefusal };

export interface ReportsDeps {
  pool: pg.Pool;
  ledger: Ledger;
  prices?: Readonly<Record<string, number>>;
}

const MAX_PARAMS_BYTES = 4096;
const MAX_RESULT_BYTES = 262144;

export class Reports {
  private readonly prices: Readonly<Record<string, number>>;
  constructor(private readonly deps: ReportsDeps) {
    this.prices = deps.prices ?? DEFAULT_REPORT_PRICES;
  }

  private priceFor(kind: string): number | undefined {
    return Object.hasOwn(this.prices, kind) ? this.prices[kind] : undefined;
  }

  private static toRow(x: {
    id: string;
    kind: string;
    lang: "ar" | "en";
    params: ReportParams;
    result: ReportParams;
    credits: string;
    source: "fake" | "provider";
    created_at: Date;
  }): ReportRow {
    return {
      id: x.id,
      kind: x.kind,
      lang: x.lang,
      params: x.params,
      result: x.result,
      credits: Number(x.credits),
      source: x.source,
      createdAt: x.created_at,
    };
  }

  async get(workspaceId: string, reportId: string): Promise<ReportRow | null> {
    if (!isUuid(workspaceId) || !isUuid(reportId)) return null;
    return withSystemWorkspace(this.deps.pool, workspaceId, async (c) => {
      const r = await c.query<Parameters<typeof Reports.toRow>[0]>(
        "select id, kind, lang, params, result, credits::text, source, created_at from reports where workspace_id = $1 and id = $2",
        [workspaceId, reportId],
      );
      const row = r.rows[0];
      return row === undefined ? null : Reports.toRow(row);
    });
  }

  async list(workspaceId: string, limit = 20): Promise<ReportRow[]> {
    if (!isUuid(workspaceId)) return [];
    const n = Math.min(Math.max(Math.floor(limit), 1), 100);
    return withSystemWorkspace(this.deps.pool, workspaceId, async (c) => {
      const r = await c.query<Parameters<typeof Reports.toRow>[0]>(
        "select id, kind, lang, params, result, credits::text, source, created_at from reports where workspace_id = $1 order by created_at desc, id limit $2",
        [workspaceId, n],
      );
      return r.rows.map((x) => Reports.toRow(x));
    });
  }

  /**
   * Generate one credit-priced report. `generate` is called at most once per report id and must return
   * the report content plus where it came from. Ledger errors (insufficient_credits and friends)
   * propagate to the caller.
   */
  async generate(
    workspaceId: string,
    input: {
      reportId: string;
      kind: string;
      lang: string;
      params: ReportParams;
      createdBy?: string;
      generate: () => Promise<{ source: "fake" | "provider"; result: ReportParams }>;
    },
  ): Promise<ReportOutcome> {
    const price = this.priceFor(input.kind);
    if (price === undefined) return { ok: false, reason: "unknown_kind" };
    // Callers are not always typed, so params is checked as unknown before it is trusted.
    const params: unknown = input.params;
    const paramsBytes =
      params !== null && typeof params === "object" && !Array.isArray(params)
        ? Buffer.byteLength(JSON.stringify(params), "utf8")
        : 0;
    if (
      !isUuid(workspaceId) ||
      !isUuid(input.reportId) ||
      input.kind.length < 2 ||
      input.kind.length > 40 ||
      (input.lang !== "ar" && input.lang !== "en") ||
      params === null ||
      typeof params !== "object" ||
      Array.isArray(params) ||
      paramsBytes > MAX_PARAMS_BYTES ||
      (input.createdBy !== undefined && !isUuid(input.createdBy))
    )
      return { ok: false, reason: "invalid" };

    const existing = await this.get(workspaceId, input.reportId);
    if (existing !== null) return { ok: true, replay: true, report: existing };

    // Each attempt gets its own key suffix, so a retry after a released failure reserves again instead
    // of replaying the dead reservation. A crashed attempt's held reservation expires in the Ledger.
    const base = `report:${input.reportId}:${randomUUID()}`;
    const held = await this.deps.ledger.reserve(workspaceId, {
      amount: price,
      key: `${base}:reserve`,
    });
    if (held.replay) throw new Error("reserve key replayed"); // unreachable: the suffix is fresh

    // The generator is injected, so its return is checked as unknown before anything is stored.
    let produced: { source: "fake" | "provider"; result: ReportParams };
    try {
      const raw: unknown = await input.generate();
      if (
        raw === null ||
        typeof raw !== "object" ||
        !("source" in raw) ||
        !("result" in raw) ||
        (raw.source !== "fake" && raw.source !== "provider") ||
        raw.result === null ||
        typeof raw.result !== "object" ||
        Array.isArray(raw.result) ||
        Buffer.byteLength(JSON.stringify(raw.result), "utf8") > MAX_RESULT_BYTES
      )
        throw new RangeError("bad report result");
      produced = { source: raw.source, result: raw.result as ReportParams };
    } catch (error) {
      await this.deps.ledger.release(workspaceId, held.reservationId, `${base}:release`);
      throw error;
    }

    let report: ReportRow | null;
    try {
      report = await withSystemWorkspace(this.deps.pool, workspaceId, async (c) => {
        const r = await c.query<Parameters<typeof Reports.toRow>[0]>(
          `insert into reports (id, workspace_id, kind, lang, params, result, credits, source, created_by)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           on conflict (id) do nothing
           returning id, kind, lang, params, result, credits::text, source, created_at`,
          [
            input.reportId,
            workspaceId,
            input.kind,
            input.lang,
            JSON.stringify(params),
            JSON.stringify(produced.result),
            price,
            produced.source,
            input.createdBy ?? null,
          ],
        );
        const row = r.rows[0];
        return row === undefined ? null : Reports.toRow(row);
      });
    } catch (error) {
      await this.deps.ledger.release(workspaceId, held.reservationId, `${base}:release`);
      throw error;
    }
    if (report === null) {
      // Lost a race with the same id: the other attempt stored it, so charge nothing and return theirs.
      await this.deps.ledger.release(workspaceId, held.reservationId, `${base}:release`);
      const winner = await this.get(workspaceId, input.reportId);
      if (winner === null) throw new Error(`report ${input.reportId} missing after conflict`);
      return { ok: true, replay: true, report: winner };
    }
    await this.deps.ledger.commit(workspaceId, held.reservationId, price, `${base}:commit`);
    return { ok: true, replay: false, report };
  }
}
