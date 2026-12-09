// ADR-016 slice 5: the inert backend of the manual AI visibility check. It ties together the member check,
// the per-user rate limit, the plan's monthly check cap, the credit reserve and settle (runManualCheck),
// the engine call and the stored result. While AI_VISIBILITY_LIVE_ENABLED is not "true" it refuses with
// not_live before anything else happens: no engine is built, no credit moves, nothing is stored. Real
// engine wiring (a key through the vault) is a later step: the default engine factory throws
// NOT_CONFIGURED. Errors are fixed codes, never provider or database text.
import {
  AiQuota,
  Ledger,
  LedgerError,
  creditsForSamples,
  readPlanAllowances,
  readUsage,
  runManualCheck,
} from "@seo-geo/credits";
import {
  AI_CREDIT_PRICES,
  ProviderError,
  collectSourceLinks,
  countMentions,
  isAiVisibilityLiveEnabled,
  type AnswerEngineProvider,
  type CostClass,
  type SourceLink,
} from "@seo-geo/providers";
import { TenantError, withMember } from "@seo-geo/tenancy";
import type pg from "pg";
import { getPool } from "./db-pool";
import { RULES, withinLimit } from "./rate-limits";

export const AI_CHECK_SAMPLES = 3;

export type AiCheckError =
  | "forbidden"
  | "invalid"
  | "rate_limited"
  | "not_live"
  | "not_configured"
  | "not_in_plan"
  | "monthly_check_limit"
  | "insufficient_credits"
  | "engine_failed"
  | "generic";

export interface StoredCheck {
  checkId: string;
  prompt: string;
  target: string;
  requested: number;
  returned: number;
  mentioned: number;
  charged: number;
  sources: SourceLink[];
  /** Fewer samples came back than were asked for, so the charge is proportional. */
  partial: boolean;
}

export type AiCheckOutcome =
  | { ok: true; replay: boolean; result: StoredCheck }
  | { ok: false; error: AiCheckError; used?: number; limit?: number };

export interface AiCheckInput {
  /** One uuid per button press: a repeated request with the same id returns the same result. */
  checkId: string;
  prompt: string;
  /** Brand name or domain to look for in the answers. */
  target: string;
  lang: "ar" | "en";
}

export interface AiCheckDeps {
  pool?: pg.Pool;
  ledger?: Ledger;
  quota?: AiQuota;
  live?: boolean;
  limit?: (userId: string) => Promise<boolean>;
  /** The engine for a cost class. The default has no key and throws NOT_CONFIGURED when used. */
  engineFor?: (cls: CostClass) => AnswerEngineProvider;
  /** The plan name for the workspace, or null when unknown. */
  plan?: (workspaceId: string, now: Date) => Promise<string | null>;
  now?: () => Date;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function defaultEngineFor(): AnswerEngineProvider {
  throw new ProviderError("NOT_CONFIGURED", "answer_engine");
}

export function validateAiCheckInput(input: AiCheckInput): AiCheckInput | null {
  const prompt = input.prompt.trim();
  const target = input.target.trim();
  if (!UUID.test(input.checkId)) return null;
  if (prompt.length < 3 || prompt.length > 500) return null;
  if (target.length < 2 || target.length > 120) return null;
  const lang: string = input.lang;
  if (lang !== "ar" && lang !== "en") return null;
  return { checkId: input.checkId, prompt, target, lang: input.lang };
}

interface Row {
  check_id: string;
  prompt: string;
  target: string;
  requested: number;
  returned: number;
  mentioned: number;
  credits_charged: number;
  sources: SourceLink[];
}

function fromRow(r: Row): StoredCheck {
  return {
    checkId: r.check_id,
    prompt: r.prompt,
    target: r.target,
    requested: r.requested,
    returned: r.returned,
    mentioned: r.mentioned,
    charged: r.credits_charged,
    sources: r.sources,
    partial: r.returned < r.requested,
  };
}

const COLUMNS =
  "check_id, prompt, target, requested, returned, mentioned, credits_charged, sources";

/** Stored checks of the workspace, newest first. Read only; any member may read. */
export async function listAiChecks(
  userId: string,
  workspaceId: string,
  limit = 20,
  pool: pg.Pool = getPool(),
): Promise<StoredCheck[]> {
  const n = Math.min(Math.max(Math.trunc(limit), 1), 100);
  const rows = await withMember(pool, userId, workspaceId, "viewer", (c) =>
    c.query<Row>(
      `select ${COLUMNS} from ai_check_results where workspace_id = $1 order by created_at desc, id desc limit $2`,
      [workspaceId, n],
    ),
  );
  return rows.rows.map(fromRow);
}

export async function runAiCheck(
  userId: string,
  workspaceId: string,
  raw: AiCheckInput,
  deps: AiCheckDeps = {},
): Promise<AiCheckOutcome> {
  const input = validateAiCheckInput(raw);
  if (input === null) return { ok: false, error: "invalid" };
  const pool = deps.pool ?? getPool();
  // Credits are spent, so an owner or admin runs it, like starting an audit. A stranger gets forbidden.
  try {
    await withMember(pool, userId, workspaceId, "admin", () => Promise.resolve());
  } catch (error) {
    return { ok: false, error: error instanceof TenantError ? "forbidden" : "generic" };
  }
  const live = deps.live ?? isAiVisibilityLiveEnabled(process.env);
  if (!live) return { ok: false, error: "not_live" };
  const limit = deps.limit ?? ((id: string) => withinLimit(RULES.aiCheck, id));
  if (!(await limit(userId))) return { ok: false, error: "rate_limited" };

  const now = deps.now?.() ?? new Date();
  const ledger = deps.ledger ?? new Ledger({ pool });
  const quota = deps.quota ?? new AiQuota({ pool });
  let plan: string | null;
  try {
    plan = deps.plan
      ? await deps.plan(workspaceId, now)
      : (
          await readUsage(pool, workspaceId, {
            period: now.toISOString().slice(0, 7),
            allowances: readPlanAllowances(process.env),
          })
        ).plan;
  } catch {
    return { ok: false, error: "generic" };
  }

  let stored: StoredCheck | undefined;
  try {
    const engine = (deps.engineFor ?? defaultEngineFor)("standard");
    const price = AI_CREDIT_PRICES.check[engine.costClass];
    const out = await runManualCheck(ledger, {
      workspaceId,
      checkId: input.checkId,
      price,
      requested: AI_CHECK_SAMPLES,
      // Unknown plan (no monthly grant yet): no cap is applied, credits are the only bound (UNVERIFIED choice).
      ...(plan === null ? {} : { cap: { quota, plan, now } }),
      run: async () => {
        const res = await engine.exec({
          prompt: input.prompt,
          lang: input.lang,
          samples: AI_CHECK_SAMPLES,
          maxSearchesPerSample: 1,
        });
        const samples = res.data;
        const returned = Math.min(samples.length, AI_CHECK_SAMPLES);
        if (returned === 0) return { returned: 0 };
        const charged = creditsForSamples(price, AI_CHECK_SAMPLES, returned);
        const row: StoredCheck = {
          checkId: input.checkId,
          prompt: input.prompt,
          target: input.target,
          requested: AI_CHECK_SAMPLES,
          returned,
          mentioned: countMentions(samples.slice(0, returned), input.target),
          charged,
          sources: collectSourceLinks(samples.slice(0, returned)),
          partial: returned < AI_CHECK_SAMPLES,
        };
        // Stored before the commit: if this fails the check is released and nothing is charged.
        await withMember(pool, userId, workspaceId, "admin", (c) =>
          c.query(
            `insert into ai_check_results (workspace_id, check_id, requested_by, prompt, lang, target, cost_class,
               requested, returned, mentioned, credits_charged, sources)
             values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb)`,
            [
              workspaceId,
              row.checkId,
              userId,
              row.prompt,
              input.lang,
              row.target,
              engine.costClass,
              row.requested,
              row.returned,
              row.mentioned,
              row.charged,
              JSON.stringify(row.sources),
            ],
          ),
        );
        stored = row;
        return { returned };
      },
    });
    if ("refused" in out) {
      return out.limit === 0
        ? { ok: false, error: "not_in_plan" }
        : { ok: false, error: "monthly_check_limit", used: out.used, limit: out.limit };
    }
    if (out.replay) {
      const rows = await withMember(pool, userId, workspaceId, "admin", (c) =>
        c.query<Row>(
          `select ${COLUMNS} from ai_check_results where workspace_id = $1 and check_id = $2`,
          [workspaceId, input.checkId],
        ),
      );
      const r = rows.rows[0];
      return r === undefined
        ? { ok: false, error: "generic" }
        : { ok: true, replay: true, result: fromRow(r) };
    }
    // No sample came back: nothing was charged and nothing was stored.
    return stored === undefined
      ? { ok: false, error: "engine_failed" }
      : { ok: true, replay: false, result: stored };
  } catch (error) {
    if (error instanceof ProviderError)
      return {
        ok: false,
        error: error.code === "NOT_CONFIGURED" ? "not_configured" : "engine_failed",
      };
    if (error instanceof LedgerError)
      return {
        ok: false,
        error: error.code === "insufficient_credits" ? "insufficient_credits" : "generic",
      };
    if (error instanceof TenantError) return { ok: false, error: "forbidden" };
    return { ok: false, error: "generic" };
  }
}
