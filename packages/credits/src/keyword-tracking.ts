// Keyword rank tracking (overnight item 10), backend only and dormant. Tracked keywords per workspace with
// a plan limit, and a weekly pass that asks an injected checker for the position of the site and stores one
// rank per keyword and ISO week. No provider is known here: the checker is a tiny structural interface, so
// tests and dry runs use fake data and nothing reaches a network. Not scheduled and not shown in any UI.
// The per-plan keyword limits are UNVERIFIED product guesses (the owner has not set them).
import { isUuid, withSystemWorkspace } from "@seo-geo/tenancy";
import type pg from "pg";
import { weekOf } from "./ai-quota.ts";

/** UNVERIFIED defaults, replace when the owner decides. A plan not listed tracks nothing. */
export const DEFAULT_KEYWORD_LIMITS: Readonly<Record<string, number>> = {
  basic: 0,
  pro: 50,
  agency: 250,
};

export interface KeywordChecker {
  /** Where the number comes from, stored with each rank. */
  readonly source: "fake" | "provider";
  /** 1-based position of the site for this keyword, or null when it was not in the checked results. Throws on failure. */
  position(input: {
    keyword: string;
    lang: "ar" | "en";
    country: string;
    domain: string;
  }): Promise<number | null>;
}

export type KeywordRefusal = "plan_has_no_keywords" | "keyword_limit" | "invalid";

export interface KeywordRow {
  id: string;
  keyword: string;
  lang: "ar" | "en";
  country: string;
  domain: string;
  active: boolean;
}

export interface KeywordRankRow {
  keywordId: string;
  week: string;
  position: number | null;
}

export interface KeywordRunSummary {
  week: string;
  stored: number;
  alreadyDone: number;
  failed: number;
}

export interface KeywordTrackingDeps {
  pool: pg.Pool;
  limits?: Readonly<Record<string, number>>;
}

const LOCK = "select pg_advisory_xact_lock(hashtextextended('keywords:' || $1::text, 0))";
const DOMAIN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

export class KeywordTracking {
  private readonly limits: Readonly<Record<string, number>>;
  constructor(private readonly deps: KeywordTrackingDeps) {
    this.limits = deps.limits ?? DEFAULT_KEYWORD_LIMITS;
  }

  private limitFor(plan: string): number {
    return Object.hasOwn(this.limits, plan) ? (this.limits[plan] ?? 0) : 0;
  }

  async addKeyword(
    workspaceId: string,
    plan: string,
    input: { keyword: string; lang: string; country: string; domain: string; createdBy?: string },
  ): Promise<{ ok: true; id: string } | { ok: false; reason: KeywordRefusal }> {
    const keyword = input.keyword.trim();
    const domain = input.domain.trim().toLowerCase();
    if (
      !isUuid(workspaceId) ||
      keyword.length < 2 ||
      keyword.length > 200 ||
      (input.lang !== "ar" && input.lang !== "en") ||
      !/^[A-Z]{2}$/.test(input.country) ||
      !DOMAIN.test(domain) ||
      domain.length > 253 ||
      (input.createdBy !== undefined && !isUuid(input.createdBy))
    )
      return { ok: false, reason: "invalid" };
    const limit = this.limitFor(plan);
    if (limit === 0) return { ok: false, reason: "plan_has_no_keywords" };
    return withSystemWorkspace(this.deps.pool, workspaceId, async (c) => {
      await c.query(LOCK, [workspaceId]);
      const n = await c.query<{ n: string }>(
        "select count(*)::text as n from tracked_keywords where workspace_id = $1 and active",
        [workspaceId],
      );
      if (Number(n.rows[0]?.n ?? "0") >= limit)
        return { ok: false, reason: "keyword_limit" } as const;
      const r = await c.query<{ id: string }>(
        `insert into tracked_keywords (workspace_id, keyword, lang, country, domain, created_by)
         values ($1, $2, $3, $4, $5, $6) returning id`,
        [workspaceId, keyword, input.lang, input.country, domain, input.createdBy ?? null],
      );
      return { ok: true, id: r.rows[0]?.id ?? "" } as const;
    });
  }

  /** Switch a keyword off or on. Switching on counts against the plan limit like a new keyword. */
  async setActive(
    workspaceId: string,
    plan: string,
    keywordId: string,
    active: boolean,
  ): Promise<{ ok: boolean; reason?: KeywordRefusal | "not_found" }> {
    if (!isUuid(workspaceId) || !isUuid(keywordId)) return { ok: false, reason: "invalid" };
    const limit = this.limitFor(plan);
    return withSystemWorkspace(this.deps.pool, workspaceId, async (c) => {
      await c.query(LOCK, [workspaceId]);
      if (active) {
        if (limit === 0) return { ok: false, reason: "plan_has_no_keywords" } as const;
        const n = await c.query<{ n: string }>(
          "select count(*)::text as n from tracked_keywords where workspace_id = $1 and active and id <> $2",
          [workspaceId, keywordId],
        );
        if (Number(n.rows[0]?.n ?? "0") >= limit)
          return { ok: false, reason: "keyword_limit" } as const;
      }
      const r = await c.query(
        "update tracked_keywords set active = $3, updated_at = now() where workspace_id = $1 and id = $2",
        [workspaceId, keywordId, active],
      );
      return r.rowCount === 1
        ? ({ ok: true } as const)
        : ({ ok: false, reason: "not_found" } as const);
    });
  }

  async listKeywords(workspaceId: string): Promise<KeywordRow[]> {
    if (!isUuid(workspaceId)) return [];
    return withSystemWorkspace(this.deps.pool, workspaceId, async (c) => {
      const r = await c.query<KeywordRow>(
        "select id, keyword, lang, country, domain, active from tracked_keywords where workspace_id = $1 order by created_at, id",
        [workspaceId],
      );
      return r.rows;
    });
  }

  /** Stored ranks, newest week first, at most `weeks` weeks per keyword (1 to 52). */
  async ranks(workspaceId: string, weeks = 12): Promise<KeywordRankRow[]> {
    if (!isUuid(workspaceId)) return [];
    const n = Math.min(Math.max(Math.floor(weeks), 1), 52);
    return withSystemWorkspace(this.deps.pool, workspaceId, async (c) => {
      const r = await c.query<{ keyword_id: string; week: string; position: number | null }>(
        `select keyword_id, week, position from (
           select keyword_id, week, position,
                  row_number() over (partition by keyword_id order by week desc) as rn
           from keyword_ranks where workspace_id = $1) t
         where rn <= $2 order by week desc, keyword_id`,
        [workspaceId, n],
      );
      return r.rows.map((x) => ({ keywordId: x.keyword_id, week: x.week, position: x.position }));
    });
  }

  /**
   * One weekly pass for a workspace. Safe to run twice in a week: a keyword that already has a rank for the
   * week is not asked again. A failing check stores nothing for that keyword (so it is retried next run) and
   * the others go on. A plan with no keyword limit does nothing.
   */
  async runWeek(
    workspaceId: string,
    input: { plan: string; checker: KeywordChecker; at: Date },
  ): Promise<KeywordRunSummary> {
    const { week } = weekOf(input.at);
    const out: KeywordRunSummary = { week, stored: 0, alreadyDone: 0, failed: 0 };
    if (this.limitFor(input.plan) === 0) return out;
    for (const k of (await this.listKeywords(workspaceId)).filter((x) => x.active)) {
      const done = await withSystemWorkspace(this.deps.pool, workspaceId, async (c) => {
        const r = await c.query(
          "select 1 from keyword_ranks where workspace_id = $1 and keyword_id = $2 and week = $3",
          [workspaceId, k.id, week],
        );
        return r.rowCount === 1;
      });
      if (done) {
        out.alreadyDone += 1;
        continue;
      }
      let position: number | null;
      try {
        position = await input.checker.position({
          keyword: k.keyword,
          lang: k.lang,
          country: k.country,
          domain: k.domain,
        });
        if (position !== null && (!Number.isInteger(position) || position < 1 || position > 1000))
          throw new RangeError("position");
      } catch {
        out.failed += 1;
        continue;
      }
      const stored = await withSystemWorkspace(this.deps.pool, workspaceId, async (c) => {
        const r = await c.query(
          `insert into keyword_ranks (workspace_id, keyword_id, week, position, source)
           values ($1, $2, $3, $4, $5) on conflict (workspace_id, keyword_id, week) do nothing`,
          [workspaceId, k.id, week, position, input.checker.source],
        );
        return r.rowCount === 1;
      });
      if (stored) out.stored += 1;
      else out.alreadyDone += 1;
    }
    return out;
  }
}
