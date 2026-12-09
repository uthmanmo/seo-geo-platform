// ADR-016 slice B (backend): tracked prompts and the weekly tracking run. A run takes each active prompt on
// each engine once per ISO week: it claims the plan quota (AiQuota, no credits), asks the engine for ONE
// sample, stores one result row, and voids the claim when the engine fails so the slot is free again.
// Engines are injected as a tiny structural interface, so this package knows no provider and no network.
// Plan limits are hard: no overage. Not scheduled yet (the job is a later PR) and not shown in any UI.
import { isUuid, withSystemWorkspace } from "@seo-geo/tenancy";
import type pg from "pg";
import { AiQuota, weekOf } from "./ai-quota.ts";

export interface TrackedAnswer {
  mentioned: boolean;
  sources: { url: string; title?: string }[];
}

/** One engine as the runner sees it. `id` is internal and never shown to customers. */
export interface TrackingEngine {
  id: string;
  /** Ask one sample. Throws on any failure: the runner voids the claim. */
  ask(input: { prompt: string; lang: "ar" | "en"; target: string }): Promise<TrackedAnswer>;
}

export type PromptRefusal = "plan_has_no_tracking" | "prompt_limit" | "invalid";

export interface PromptRow {
  id: string;
  prompt: string;
  lang: "ar" | "en";
  target: string;
  active: boolean;
  createdAt: Date;
}

export interface WeekHistoryRow {
  week: string;
  engine: string;
  mentioned: boolean;
  sources: { url: string; title?: string }[];
}

export interface TrackingRunSummary {
  week: string;
  stored: number;
  alreadyDone: number;
  failed: number;
  refused: number;
  skipped: number;
}

export interface AiTrackingDeps {
  pool: pg.Pool;
  quota: AiQuota;
}

const WORKSPACE_LOCK = "select pg_advisory_xact_lock(hashtextextended('credits:' || $1::text, 0))";

export class AiTracking {
  constructor(private readonly deps: AiTrackingDeps) {}

  async createPrompt(
    workspaceId: string,
    input: {
      plan: string;
      prompt: string;
      lang: string;
      target: string;
      createdBy?: string;
    },
  ): Promise<{ ok: true; id: string } | { ok: false; reason: PromptRefusal }> {
    const prompt = input.prompt.trim();
    const target = input.target.trim();
    if (
      !isUuid(workspaceId) ||
      prompt.length < 3 ||
      prompt.length > 500 ||
      target.length < 2 ||
      target.length > 120 ||
      (input.lang !== "ar" && input.lang !== "en") ||
      (input.createdBy !== undefined && !isUuid(input.createdBy))
    )
      return { ok: false, reason: "invalid" };
    const limits = this.deps.quota.limitsFor(input.plan);
    if (limits.prompts === 0) return { ok: false, reason: "plan_has_no_tracking" };
    return withSystemWorkspace(this.deps.pool, workspaceId, async (c) => {
      await c.query(WORKSPACE_LOCK, [workspaceId]);
      const n = await c.query<{ n: string }>(
        "select count(*)::text as n from ai_prompts where workspace_id = $1 and active",
        [workspaceId],
      );
      if (Number(n.rows[0]?.n ?? "0") >= limits.prompts)
        return { ok: false, reason: "prompt_limit" } as const;
      const r = await c.query<{ id: string }>(
        `insert into ai_prompts (workspace_id, prompt, lang, target, created_by)
         values ($1, $2, $3, $4, $5) returning id`,
        [workspaceId, prompt, input.lang, target, input.createdBy ?? null],
      );
      return { ok: true, id: r.rows[0]?.id ?? "" } as const;
    });
  }

  /** Switch a prompt off or on. Switching on counts against the plan limit like a new prompt. */
  async setActive(
    workspaceId: string,
    plan: string,
    promptId: string,
    active: boolean,
  ): Promise<{ ok: boolean; reason?: PromptRefusal | "not_found" }> {
    if (!isUuid(workspaceId) || !isUuid(promptId)) return { ok: false, reason: "invalid" };
    const limits = this.deps.quota.limitsFor(plan);
    return withSystemWorkspace(this.deps.pool, workspaceId, async (c) => {
      await c.query(WORKSPACE_LOCK, [workspaceId]);
      if (active) {
        if (limits.prompts === 0) return { ok: false, reason: "plan_has_no_tracking" } as const;
        const n = await c.query<{ n: string }>(
          "select count(*)::text as n from ai_prompts where workspace_id = $1 and active and id <> $2",
          [workspaceId, promptId],
        );
        if (Number(n.rows[0]?.n ?? "0") >= limits.prompts)
          return { ok: false, reason: "prompt_limit" } as const;
      }
      const r = await c.query(
        "update ai_prompts set active = $3, updated_at = now() where workspace_id = $1 and id = $2",
        [workspaceId, promptId, active],
      );
      return r.rowCount === 1
        ? ({ ok: true } as const)
        : ({ ok: false, reason: "not_found" } as const);
    });
  }

  async listPrompts(workspaceId: string): Promise<PromptRow[]> {
    if (!isUuid(workspaceId)) return [];
    return withSystemWorkspace(this.deps.pool, workspaceId, async (c) => {
      const r = await c.query<{
        id: string;
        prompt: string;
        lang: "ar" | "en";
        target: string;
        active: boolean;
        created_at: Date;
      }>(
        "select id, prompt, lang, target, active, created_at from ai_prompts where workspace_id = $1 order by created_at, id",
        [workspaceId],
      );
      return r.rows.map((x) => ({
        id: x.id,
        prompt: x.prompt,
        lang: x.lang,
        target: x.target,
        active: x.active,
        createdAt: x.created_at,
      }));
    });
  }

  /** Simple history of one prompt: newest week first, one row per engine and week. */
  async history(workspaceId: string, promptId: string, weeks = 12): Promise<WeekHistoryRow[]> {
    if (!isUuid(workspaceId) || !isUuid(promptId)) return [];
    const limit = Math.min(Math.max(Math.floor(weeks), 1), 52) * 10;
    return withSystemWorkspace(this.deps.pool, workspaceId, async (c) => {
      const r = await c.query<{
        week: string;
        engine: string;
        mentioned: number;
        sources: { url: string; title?: string }[];
      }>(
        `select week, engine, mentioned, sources from ai_tracking_results
          where workspace_id = $1 and prompt_id = $2 order by week desc, engine limit $3`,
        [workspaceId, promptId, limit],
      );
      return r.rows.map((x) => ({
        week: x.week,
        engine: x.engine,
        mentioned: x.mentioned === 1,
        sources: x.sources,
      }));
    });
  }

  /**
   * One weekly pass for a workspace. Safe to run twice in a week: a stored result is never asked again,
   * and a claimed-but-unstored slot (a crash) is picked up from its replayed claim. Sequential on purpose.
   */
  async runWeek(
    workspaceId: string,
    input: { plan: string; engines: readonly TrackingEngine[]; at: Date },
  ): Promise<TrackingRunSummary> {
    const { week } = weekOf(input.at);
    const out: TrackingRunSummary = {
      week,
      stored: 0,
      alreadyDone: 0,
      failed: 0,
      refused: 0,
      skipped: 0,
    };
    if (this.deps.quota.limitsFor(input.plan).prompts === 0) return out;
    const prompts = (await this.listPrompts(workspaceId)).filter((p) => p.active);
    for (const p of prompts) {
      for (const engine of input.engines) {
        const key = `track:${week}:${p.id}:${engine.id}`;
        const done = await this.hasResult(workspaceId, p.id, engine.id, week);
        if (done) {
          out.alreadyDone += 1;
          continue;
        }
        const claim = await this.deps.quota.claim(workspaceId, {
          plan: input.plan,
          promptId: p.id,
          engine: engine.id,
          at: input.at,
          key,
        });
        if (claim.status === "refused") {
          // Counted without a stored result happens only after a crash: leave it, a replay returns it.
          out.refused += 1;
          continue;
        }
        let answer: TrackedAnswer | undefined;
        try {
          answer = await engine.ask({ prompt: p.prompt, lang: p.lang, target: p.target });
        } catch {
          answer = undefined;
        }
        if (answer === undefined) {
          await this.deps.quota.void(workspaceId, {
            runId: claim.runId,
            key: `void:${key}`,
            reason: "engine_failed",
          });
          out.failed += 1;
          continue;
        }
        try {
          await this.store(workspaceId, p.id, engine.id, week, claim.runId, answer);
          out.stored += 1;
        } catch {
          await this.deps.quota.void(workspaceId, {
            runId: claim.runId,
            key: `void:${key}`,
            reason: "store_failed",
          });
          out.failed += 1;
        }
      }
    }
    return out;
  }

  private async hasResult(workspaceId: string, promptId: string, engine: string, week: string) {
    return withSystemWorkspace(this.deps.pool, workspaceId, async (c) => {
      const r = await c.query(
        "select 1 from ai_tracking_results where workspace_id = $1 and prompt_id = $2 and engine = $3 and week = $4",
        [workspaceId, promptId, engine, week],
      );
      return r.rowCount === 1;
    });
  }

  private async store(
    workspaceId: string,
    promptId: string,
    engine: string,
    week: string,
    runId: string,
    a: TrackedAnswer,
  ) {
    const sources = a.sources
      .filter((s) => /^https?:\/\//i.test(s.url))
      .slice(0, 20)
      .map((s) => (s.title === undefined ? { url: s.url } : { url: s.url, title: s.title }));
    await withSystemWorkspace(this.deps.pool, workspaceId, (c) =>
      c.query(
        `insert into ai_tracking_results (workspace_id, prompt_id, engine, week, run_id, returned, mentioned, sources)
         values ($1,$2,$3,$4,$5,1,$6,$7::jsonb)`,
        [workspaceId, promptId, engine, week, runId, a.mentioned ? 1 : 0, JSON.stringify(sources)],
      ),
    );
  }
}
