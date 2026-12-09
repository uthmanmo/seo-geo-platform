// ADR-016 slice B part 3: the web side of tracked prompts. Every member sees them; an owner or admin
// adds, pauses and resumes. The actor and the workspace come from the session, never from the form.
// Errors are fixed codes. No engine name is returned: a week is summarised as "mentioned in N of M answers".
import { AiQuota, AiTracking, readWorkspacePlan } from "@seo-geo/credits";
import { TenantError, withMember } from "@seo-geo/tenancy";
import type pg from "pg";
import { getPool } from "./db-pool";

export type PromptsError =
  "forbidden" | "invalid" | "plan_has_no_tracking" | "prompt_limit" | "not_found" | "generic";

export interface WeekSummary {
  week: string;
  mentioned: number;
  returned: number;
}

export interface PromptView {
  id: string;
  prompt: string;
  target: string;
  active: boolean;
  weeks: WeekSummary[];
}

export interface PromptsOverview {
  limit: number;
  used: number;
  prompts: PromptView[];
}

const HISTORY_WEEKS = 8;

export async function loadPrompts(
  userId: string,
  workspaceId: string,
  pool: pg.Pool = getPool(),
): Promise<PromptsOverview> {
  await withMember(pool, userId, workspaceId, "viewer", () => Promise.resolve());
  const quota = new AiQuota({ pool });
  const tracking = new AiTracking({ pool, quota });
  const plan = await readWorkspacePlan(pool, workspaceId);
  const rows = await tracking.listPrompts(workspaceId);
  const prompts: PromptView[] = [];
  for (const p of rows) {
    const history = await tracking.history(workspaceId, p.id, HISTORY_WEEKS);
    const byWeek = new Map<string, WeekSummary>();
    for (const h of history) {
      const w = byWeek.get(h.week) ?? { week: h.week, mentioned: 0, returned: 0 };
      w.returned += 1;
      if (h.mentioned) w.mentioned += 1;
      byWeek.set(h.week, w);
    }
    prompts.push({
      id: p.id,
      prompt: p.prompt,
      target: p.target,
      active: p.active,
      weeks: [...byWeek.values()].slice(0, HISTORY_WEEKS),
    });
  }
  return {
    limit: quota.limitsFor(plan).prompts,
    used: rows.filter((p) => p.active).length,
    prompts,
  };
}

async function asAdmin(
  pool: pg.Pool,
  userId: string,
  workspaceId: string,
): Promise<PromptsError | null> {
  try {
    await withMember(pool, userId, workspaceId, "admin", () => Promise.resolve());
    return null;
  } catch (error) {
    return error instanceof TenantError ? "forbidden" : "generic";
  }
}

export async function addPrompt(
  userId: string,
  workspaceId: string,
  input: { prompt: string; target: string; lang: "ar" | "en" },
  pool: pg.Pool = getPool(),
): Promise<{ ok: true } | { ok: false; error: PromptsError }> {
  const denied = await asAdmin(pool, userId, workspaceId);
  if (denied !== null) return { ok: false, error: denied };
  try {
    const plan = await readWorkspacePlan(pool, workspaceId);
    const tracking = new AiTracking({ pool, quota: new AiQuota({ pool }) });
    const r = await tracking.createPrompt(workspaceId, { plan, ...input, createdBy: userId });
    return r.ok ? { ok: true } : { ok: false, error: r.reason };
  } catch {
    return { ok: false, error: "generic" };
  }
}

export async function setPromptActive(
  userId: string,
  workspaceId: string,
  promptId: string,
  active: boolean,
  pool: pg.Pool = getPool(),
): Promise<{ ok: true } | { ok: false; error: PromptsError }> {
  const denied = await asAdmin(pool, userId, workspaceId);
  if (denied !== null) return { ok: false, error: denied };
  try {
    const plan = await readWorkspacePlan(pool, workspaceId);
    const tracking = new AiTracking({ pool, quota: new AiQuota({ pool }) });
    const r = await tracking.setActive(workspaceId, plan, promptId, active);
    return r.ok
      ? { ok: true }
      : {
          ok: false,
          error: r.reason === undefined || r.reason === "invalid" ? "invalid" : r.reason,
        };
  } catch {
    return { ok: false, error: "generic" };
  }
}
