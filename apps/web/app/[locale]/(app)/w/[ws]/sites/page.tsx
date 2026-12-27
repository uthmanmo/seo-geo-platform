import { translate } from "@seo-geo/i18n";
import { hasRole } from "@seo-geo/tenancy";
import Link from "next/link";
import { notFound } from "next/navigation";
import { resolveLocale } from "../../../../../../lib/locale";
import { listWorkspaceSites } from "../../../../../../lib/sites-service";
import { siteTitle } from "../../../../../../lib/site-label";
import { siteErrorKey, statusKey } from "../../../../../../lib/sites-view";
import { getWorkspaceContext } from "../../../../../../lib/workspace-context";
import { Badge } from "../../../../../../components/ui/badge";
import { Button } from "../../../../../../components/ui/button";
import { FIELD_CLASS, Input } from "../../../../../../components/ui/input";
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
      <div>
        <h1>{t("sites.title")}</h1>
        <p role="alert">{t("sites.error.generic")}</p>
      </div>
    );
  }
  const live = sites.filter((s) => s.status !== "archived");
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 text-prism-fg">
      <h1 className="text-2xl font-semibold">{t("sites.title")}</h1>
      {errorKey === null ? null : (
        <p role="alert" className="text-sm text-prism-danger">
          {t(errorKey)}
        </p>
      )}
      {canWrite ? (
        <form
          action={addSiteAction.bind(null, lang, ws)}
          className="flex flex-col gap-3 rounded-prism-card border border-prism-border bg-prism-bg p-5 shadow-prism-card"
        >
          <label className={FIELD_CLASS}>
            {t("sites.addDialog.url")}
            <Input
              name="domain"
              type="text"
              required
              maxLength={253}
              dir="ltr"
              autoComplete="off"
            />
          </label>
          <label className={FIELD_CLASS}>
            {t("sites.addDialog.name")}
            <Input name="name" type="text" maxLength={120} autoComplete="off" />
          </label>
          <p className="text-sm text-prism-muted">{t("sites.addForm.hint")}</p>
          <Button type="submit" className="self-start">
            {t("sites.addForm.submit")}
          </Button>
        </form>
      ) : (
        <p className="text-sm text-prism-muted">{t("sites.viewerHint")}</p>
      )}
      {live.length === 0 ? (
        <section className="flex flex-col gap-1 rounded-prism-card border border-dashed border-prism-border p-8 text-center">
          <h2 className="text-lg font-semibold">{t("sites.empty.title")}</h2>
          <p className="text-sm text-prism-muted">{t("sites.empty.body")}</p>
        </section>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {live.map((site) => {
            const label = siteTitle(site);
            return (
              <li key={site.id}>
                <Link
                  href={`/${lang}/w/${ws}/sites/${site.id}`}
                  dir="ltr"
                  className="flex items-center justify-between gap-3 rounded-prism-card border border-prism-border bg-prism-bg px-5 py-4 text-prism-fg no-underline transition duration-200 ease-prism hover:shadow-prism-card motion-reduce:transition-none"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="font-medium" dir="auto">
                      {label.title}
                    </span>
                    {label.secondary === null ? null : (
                      <span className="text-sm text-prism-muted" dir="auto">
                        {label.secondary}
                      </span>
                    )}
                  </span>
                  <Badge tone={site.status === "verified" ? "accent" : "neutral"} dir="auto">
                    {t(statusKey(site.status))}
                  </Badge>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
