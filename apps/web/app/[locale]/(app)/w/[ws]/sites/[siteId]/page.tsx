import { describeChallenge } from "@seo-geo/core/site-verification";
import { translate } from "@seo-geo/i18n";
import { hasRole, isUuid } from "@seo-geo/tenancy";
import Link from "next/link";
import { notFound } from "next/navigation";
import { resolveLocale } from "../../../../../../../lib/locale";
import { getWorkspaceSite } from "../../../../../../../lib/sites-service";
import {
  failureKey,
  parseResult,
  siteErrorKey,
  statusKey,
} from "../../../../../../../lib/sites-view";
import { getWorkspaceContext } from "../../../../../../../lib/workspace-context";
import { archiveSiteAction, runCheckAction, startCheckAction } from "../actions";

const METHODS = ["dns_txt", "html_file", "meta_tag"] as const;

export default async function SiteDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; ws: string; siteId: string }>;
  searchParams?: Promise<{ error?: string; result?: string; code?: string }>;
}): Promise<React.ReactNode> {
  const { locale, ws, siteId } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null || !isUuid(siteId)) notFound();
  const lang = resolved.lang;
  const t = (key: string): string => translate(lang, key);
  const workspace = await getWorkspaceContext(ws);
  const canWrite = hasRole(workspace.role, "admin");
  const query = await searchParams;
  const errorKey = siteErrorKey(query?.error);
  const result = parseResult(query?.result);
  const failure = failureKey(query?.code);
  let detail;
  try {
    detail = await getWorkspaceSite(workspace.userId, workspace.workspaceId, siteId);
  } catch {
    return (
      <main id="main">
        <h1>{t("sites.title")}</h1>
        <p role="alert">{t("sites.error.generic")}</p>
      </main>
    );
  }
  if (detail === null) notFound();
  const { site, verification } = detail;
  const live =
    verification !== null &&
    verification.status === "pending" &&
    verification.expiresAt.getTime() > Date.now()
      ? verification
      : null;
  const challenge =
    live === null
      ? null
      : describeChallenge(site.domain, live.method as (typeof METHODS)[number], live.token);
  const archived = site.status === "archived";
  return (
    <main id="main">
      <p>
        <Link href={`/${lang}/w/${ws}/sites`}>{t("sites.detail.back")}</Link>
      </p>
      <h1 dir="ltr">{site.domain}</h1>
      <p>{t(statusKey(site.status))}</p>
      <p>
        <Link href={`/${lang}/w/${ws}/sites/${site.id}/audit`}>{t("audit.page.link")}</Link>
      </p>
      {errorKey === null ? null : <p role="alert">{t(errorKey)}</p>}
      {result === null ? null : (
        <p role={result === "verified" ? "status" : "alert"}>
          {t(`sites.verify.result.${result}`)}
          {failure === null ? null : <> {t(failure)}</>}
        </p>
      )}
      {archived ? null : (
        <section>
          <h2>{t("sites.verify.title")}</h2>
          {site.status === "verified" ? null : <p>{t("sites.verify.intro")}</p>}
          {challenge !== null && live !== null ? (
            <>
              <p>{t(`sites.verify.method.${challenge.method}`)}</p>
              <dl>
                <dt>{t("sites.verify.where")}</dt>
                <dd dir="ltr">
                  <code>{challenge.instruction.where}</code>
                </dd>
                <dt>{t("sites.verify.value")}</dt>
                <dd dir="ltr">
                  <code>{challenge.instruction.value}</code>
                </dd>
              </dl>
              <p>
                {t("sites.verify.expires")}{" "}
                <bdi dir="ltr">
                  {live.expiresAt.toISOString().slice(0, 16).replace("T", " ")} UTC
                </bdi>
              </p>
              {canWrite ? (
                <form action={runCheckAction.bind(null, lang, ws, site.id)}>
                  <input type="hidden" name="verificationId" value={live.id} />
                  <button type="submit">{t("sites.verify.check")}</button>
                </form>
              ) : null}
            </>
          ) : verification === null ? (
            <p>{t("sites.verify.noneYet")}</p>
          ) : null}
          {canWrite ? (
            <form action={startCheckAction.bind(null, lang, ws, site.id)}>
              <label>
                {t("sites.verify.title")}
                <select name="method" defaultValue="dns_txt">
                  {METHODS.map((m) => (
                    <option key={m} value={m}>
                      {t(`sites.verify.method.${m}`)}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit">
                {t(site.status === "verified" ? "sites.verify.reverify" : "sites.verify.start")}
              </button>
            </form>
          ) : (
            <p>{t("sites.viewerHint")}</p>
          )}
        </section>
      )}
      {canWrite && !archived ? (
        <section>
          <p>{t("sites.detail.archiveNote")}</p>
          <form action={archiveSiteAction.bind(null, lang, ws, site.id)}>
            <button type="submit">{t("sites.detail.archive")}</button>
          </form>
        </section>
      ) : null}
    </main>
  );
}
