"use server";

import { redirect } from "next/navigation";
import { resolveLocale } from "../../../../../../lib/locale";
import { RULES, withinLimit } from "../../../../../../lib/rate-limits";
import {
  addSite,
  archiveWorkspaceSite,
  renameWorkspaceSite,
  runSiteCheck,
  startSiteCheck,
} from "../../../../../../lib/sites-service";
import { getWorkspaceContext } from "../../../../../../lib/workspace-context";
import { isUuid } from "@seo-geo/tenancy";

/** The actor and the workspace come from the session and the URL slug, never from the form. */
async function actor(locale: string, ws: string) {
  const resolved = resolveLocale(locale);
  if (resolved === null) redirect("/ar/login");
  const context = await getWorkspaceContext(ws);
  return { lang: resolved.lang, context };
}

export async function addSiteAction(locale: string, ws: string, form: FormData): Promise<void> {
  const { lang, context } = await actor(locale, ws);
  const base = `/${lang}/w/${ws}/sites`;
  if (!(await withinLimit(RULES.siteChange, context.userId))) {
    redirect(`${base}?error=rateLimited`);
  }
  const raw = form.get("domain");
  const result = await addSite(
    context.userId,
    context.workspaceId,
    typeof raw === "string" ? raw : "",
    form.get("name"),
  );
  redirect(result.ok ? `${base}/${result.site.id}` : `${base}?error=${result.error}`);
}

export async function archiveSiteAction(locale: string, ws: string, siteId: string): Promise<void> {
  const { lang, context } = await actor(locale, ws);
  const base = `/${lang}/w/${ws}/sites`;
  if (!isUuid(siteId)) redirect(`${base}?error=generic`);
  if (!(await withinLimit(RULES.siteChange, context.userId))) {
    redirect(`${base}?error=rateLimited`);
  }
  let error: string | null = null;
  try {
    await archiveWorkspaceSite(context.userId, context.workspaceId, siteId);
  } catch (caught) {
    error = (caught as { name?: string }).name === "TenantError" ? "forbidden" : "generic";
  }
  redirect(error === null ? base : `${base}?error=${error}`);
}

/** Owner or admin: the name the site is shown with. An empty value goes back to the domain. */
export async function renameSiteAction(
  locale: string,
  ws: string,
  siteId: string,
  form: FormData,
): Promise<void> {
  const { lang, context } = await actor(locale, ws);
  const page = `/${lang}/w/${ws}/sites/${siteId}`;
  if (!isUuid(siteId)) redirect(`/${lang}/w/${ws}/sites?error=generic`);
  if (!(await withinLimit(RULES.siteChange, context.userId))) {
    redirect(`${page}?error=rateLimited`);
  }
  const result = await renameWorkspaceSite(
    context.userId,
    context.workspaceId,
    siteId,
    form.get("name"),
  );
  redirect(result.ok ? page : `${page}?error=${result.error}`);
}

const METHODS = ["dns_txt", "html_file", "meta_tag"] as const;

export async function startCheckAction(
  locale: string,
  ws: string,
  siteId: string,
  form: FormData,
): Promise<void> {
  const { lang, context } = await actor(locale, ws);
  const page = `/${lang}/w/${ws}/sites/${siteId}`;
  const method = METHODS.find((m) => m === form.get("method"));
  if (!isUuid(siteId) || method === undefined) redirect(`/${lang}/w/${ws}/sites?error=generic`);
  if (!(await withinLimit(RULES.siteChange, context.userId))) {
    redirect(`${page}?error=rateLimited`);
  }
  const result = await startSiteCheck(context.userId, context.workspaceId, siteId, method);
  redirect(
    result.ok ? page : `${page}?error=${result.error === "archived" ? "generic" : result.error}`,
  );
}

export async function runCheckAction(
  locale: string,
  ws: string,
  siteId: string,
  form: FormData,
): Promise<void> {
  const { lang, context } = await actor(locale, ws);
  const page = `/${lang}/w/${ws}/sites/${siteId}`;
  const id = form.get("verificationId");
  if (!isUuid(siteId) || typeof id !== "string" || !isUuid(id)) {
    redirect(`/${lang}/w/${ws}/sites?error=generic`);
  }
  if (!(await withinLimit(RULES.siteCheck, context.userId))) {
    redirect(`${page}?error=rateLimited`);
  }
  const result = await runSiteCheck(context.userId, context.workspaceId, siteId, id);
  if (!result.ok) {
    redirect(`${page}?error=${result.error === "not_found" ? "generic" : result.error}`);
  }
  const code = result.code === null ? "" : `&code=${result.code}`;
  redirect(`${page}?result=${result.recorded}${code}`);
}
