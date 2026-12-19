"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { isUuid } from "@seo-geo/tenancy";
import {
  cancelAudit,
  setWeeklyAudit,
  startAudit,
} from "../../../../../../../../lib/audit-runs-service";
import { resolveLocale } from "../../../../../../../../lib/locale";
import { getWorkspaceContext } from "../../../../../../../../lib/workspace-context";

/** The actor and the workspace come from the session and the URL slug, never from the form. */
async function actor(locale: string, ws: string) {
  const resolved = resolveLocale(locale);
  if (resolved === null) redirect("/ar/login");
  const context = await getWorkspaceContext(ws);
  return { lang: resolved.lang, context };
}

/**
 * Starts an audit run (owner or admin; the service and the database check the role again). Only
 * creates the run: nothing is crawled while the crawl switch is off. The key from the form makes a
 * double click return the same run; a missing or bad key gets a fresh one.
 */
export async function startAuditAction(
  locale: string,
  ws: string,
  siteId: string,
  form: FormData,
): Promise<void> {
  const { lang, context } = await actor(locale, ws);
  const page = `/${lang}/w/${ws}/sites/${siteId}/audit`;
  if (!isUuid(siteId)) redirect(`/${lang}/w/${ws}/sites?error=generic`);
  const raw = form.get("key");
  const key = typeof raw === "string" && isUuid(raw) ? raw : randomUUID();
  const result = await startAudit(context.userId, context.workspaceId, siteId, key);
  if (!result.ok) redirect(`${page}?error=${result.error}`);
  redirect(`${page}?notice=${result.created ? "started" : "existing"}`);
}

export async function cancelAuditAction(
  locale: string,
  ws: string,
  siteId: string,
  form: FormData,
): Promise<void> {
  const { lang, context } = await actor(locale, ws);
  const page = `/${lang}/w/${ws}/sites/${siteId}/audit`;
  const runId = form.get("runId");
  if (!isUuid(siteId) || typeof runId !== "string" || !isUuid(runId)) {
    redirect(`${page}?error=invalid`);
  }
  const result = await cancelAudit(context.userId, context.workspaceId, siteId, runId);
  if (!result.ok)
    redirect(`${page}?error=${result.error === "not_found" ? "invalid" : result.error}`);
  // A queued run is already canceled. Read that terminal state on return rather than reporting
  // a cancellation request that is still waiting for a running worker.
  if (result.outcome === "canceled") redirect(page);
  redirect(
    `${page}?notice=${result.outcome === "finished" ? "cancelFinished" : "cancelRequested"}`,
  );
}

/** US-1.4: turns the weekly scheduled audit on or off (owner or admin; checked again inside). */
export async function setWeeklyAuditAction(
  locale: string,
  ws: string,
  siteId: string,
  form: FormData,
): Promise<void> {
  const { lang, context } = await actor(locale, ws);
  const page = `/${lang}/w/${ws}/sites/${siteId}/audit`;
  if (!isUuid(siteId)) redirect(`/${lang}/w/${ws}/sites?error=generic`);
  const enabled = form.get("enabled") === "1";
  const result = await setWeeklyAudit(context.userId, context.workspaceId, siteId, enabled);
  if (!result.ok)
    redirect(`${page}?error=${result.error === "not_found" ? "invalid" : result.error}`);
  redirect(`${page}?notice=${enabled ? "weeklyOn" : "weeklyOff"}`);
}
