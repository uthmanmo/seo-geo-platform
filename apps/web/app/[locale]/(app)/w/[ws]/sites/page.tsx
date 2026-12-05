import { translate } from "@seo-geo/i18n";
import { hasRole } from "@seo-geo/tenancy";
import Link from "next/link";
import { notFound } from "next/navigation";
import { resolveLocale } from "../../../../../../lib/locale";
import { listWorkspaceSites } from "../../../../../../lib/sites-service";
import { siteErrorKey, statusKey } from "../../../../../../lib/sites-view";
import { getWorkspaceContext } from "../../../../../../lib/workspace-context";
import { addSiteAction } from "./actions";

export default async function SitesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; ws: string }>;
  searchParams?: Promise<{ error?: string }>;
}): Promise<React.ReactNode> {
  const { locale, ws } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  const lang = resolved.lang;
  const t = (key: string): string => translate(lang, key);
  const workspace = await getWorkspaceContext(ws);
  const canWrite = hasRole(workspace.role, "admin");
  const errorKey = siteErrorKey((await searchParams)?.error);
  let sites;
  try {
    sites = await listWorkspaceSites(workspace.userId, workspace.workspaceId);
  } catch {
    return (
      <main id="main">
        <h1>{t("sites.title")}</h1>
        <p role="alert">{t("sites.error.generic")}</p>
      </main>
    );
  }
  const live = sites.filter((s) => s.status !== "archived");
  return (
    <main id="main">
      <h1>{t("sites.title")}</h1>
      {errorKey === null ? null : <p role="alert">{t(errorKey)}</p>}
      {canWrite ? (
        <form action={addSiteAction.bind(null, lang, ws)}>
          <label>
            {t("sites.addDialog.url")}
            <input
              name="domain"
              type="text"
              required
              maxLength={253}
              dir="ltr"
              autoComplete="off"
            />
          </label>
          <p>{t("sites.addForm.hint")}</p>
          <button type="submit">{t("sites.addForm.submit")}</button>
        </form>
      ) : (
        <p>{t("sites.viewerHint")}</p>
      )}
      {live.length === 0 ? (
        <section>
          <h2>{t("sites.empty.title")}</h2>
          <p>{t("sites.empty.body")}</p>
        </section>
      ) : (
        <ul>
          {live.map((site) => (
            <li key={site.id}>
              <Link href={`/${lang}/w/${ws}/sites/${site.id}`} dir="ltr">
                {site.domain}
              </Link>{" "}
              <span>{t(statusKey(site.status))}</span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
