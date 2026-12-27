import { describeChallenge } from "@seo-geo/core/site-verification";
import { translate } from "@seo-geo/i18n";
import { hasRole, isUuid } from "@seo-geo/tenancy";
import Link from "next/link";
import { notFound } from "next/navigation";
import { resolveLocale } from "../../../../../../../lib/locale";
import { getWorkspaceSite } from "../../../../../../../lib/sites-service";
import { siteTitle } from "../../../../../../../lib/site-label";
import {
  siteVerificationNotice,
  siteErrorKey,
  statusKey,
} from "../../../../../../../lib/sites-view";
import { getWorkspaceContext } from "../../../../../../../lib/workspace-context";
import { Badge } from "../../../../../../../components/ui/badge";
import { Button } from "../../../../../../../components/ui/button";
import { FIELD_CLASS, Input } from "../../../../../../../components/ui/input";
import { archiveSiteAction, renameSiteAction, runCheckAction, startCheckAction } from "../actions";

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
  let detail;
  try {
    detail = await getWorkspaceSite(workspace.userId, workspace.workspaceId, siteId);
  } catch {
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-4 text-prism-fg">
        <h1 className="text-2xl font-semibold">{t("sites.title")}</h1>
        <p role="alert" className="text-sm text-prism-danger">
          {t("sites.error.generic")}
        </p>
      </div>
    );
  }
  if (detail === null) notFound();
  const { site, verification } = detail;
  const notice = siteVerificationNotice(site.status, verification, query?.result);
  const pending = verification?.status === "pending" ? verification : null;
  const pendingExpired = pending !== null && pending.expiresAt.getTime() <= Date.now();
  const live = pendingExpired ? null : pending;
  const showExpiry =
    canWrite &&
    (pendingExpired || verification?.status === "expired") &&
    notice?.result !== "expired";
  const challenge =
    live === null
      ? null
      : describeChallenge(site.domain, live.method as (typeof METHODS)[number], live.token);
  const archived = site.status === "archived";
  const label = siteTitle(site);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 text-prism-fg">
      <Link
        href={`/${lang}/w/${ws}/sites`}
        className="text-sm text-prism-muted no-underline hover:text-prism-fg"
      >
        {t("sites.detail.back")}
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex min-w-0 flex-col">
            <h1 dir="auto" className="text-2xl font-semibold">
              {label.title}
            </h1>
            {label.secondary === null ? null : (
              <span className="text-sm text-prism-muted" dir="auto">
                {label.secondary}
              </span>
            )}
          </span>
          <Badge tone={site.status === "verified" ? "accent" : "neutral"} dir="auto">
            {t(statusKey(site.status))}
          </Badge>
        </div>
        <Button asChild variant="secondary" size="sm">
          <Link href={`/${lang}/w/${ws}/sites/${site.id}/audit`} className="no-underline">
            {t("audit.page.link")}
          </Link>
        </Button>
      </div>
      {canWrite && !archived ? (
        <form
          action={renameSiteAction.bind(null, lang, ws, site.id)}
          className="flex flex-wrap items-end gap-3"
        >
          <label className={`${FIELD_CLASS} flex-1`}>
            {t("sites.addDialog.name")}
            <Input
              name="name"
              type="text"
              maxLength={120}
              autoComplete="off"
              defaultValue={site.displayName === site.domain ? "" : site.displayName}
            />
          </label>
          <Button type="submit" variant="secondary" size="sm">
            {t("common.save")}
          </Button>
        </form>
      ) : null}
      {errorKey === null ? null : (
        <p role="alert" className="text-sm text-prism-danger">
          {t(errorKey)}
        </p>
      )}
      {notice === null ? null : (
        <p
          role={notice.result === "verified" ? "status" : "alert"}
          className={
            notice.result === "verified" ? "text-sm text-prism-accent" : "text-sm text-prism-danger"
          }
        >
          {t(`sites.verify.result.${notice.result}`)}
          {notice.failure === null ? null : <> {t(notice.failure)}</>}
        </p>
      )}
      {archived ? null : (
        <section className="flex flex-col gap-4 rounded-prism-card border border-prism-border bg-prism-bg p-5 shadow-prism-card">
          <h2 className="text-lg font-semibold">{t("sites.verify.title")}</h2>
          {site.status === "verified" ? null : (
            <p className="text-sm text-prism-muted">{t("sites.verify.intro")}</p>
          )}
          {showExpiry ? (
            <p role="status" className="text-sm text-prism-muted">
              {t("sites.verify.result.expired")}
            </p>
          ) : null}
          {challenge !== null && live !== null ? (
            <>
              <p className="font-medium">{t(`sites.verify.method.${challenge.method}`)}</p>
              <dl className="m-0 flex flex-col gap-2 rounded-prism-input bg-prism-track p-4 text-sm">
                <dt className="text-prism-muted">{t("sites.verify.where")}</dt>
                <dd dir="ltr" className="m-0 break-all">
                  <code>{challenge.instruction.where}</code>
                </dd>
                <dt className="text-prism-muted">{t("sites.verify.value")}</dt>
                <dd dir="ltr" className="m-0 break-all">
                  <code>{challenge.instruction.value}</code>
                </dd>
              </dl>
              <p className="text-sm text-prism-muted">
                {t("sites.verify.expires")}{" "}
                <bdi dir="ltr">
                  {live.expiresAt.toISOString().slice(0, 16).replace("T", " ")} UTC
                </bdi>
              </p>
              {canWrite ? (
                <form
                  action={runCheckAction.bind(null, lang, ws, site.id)}
                  className="flex flex-col"
                >
                  <input type="hidden" name="verificationId" value={live.id} />
                  <Button type="submit" className="self-start">
                    {t("sites.verify.check")}
                  </Button>
                </form>
              ) : null}
            </>
          ) : verification === null ? (
            <p className="text-sm text-prism-muted">{t("sites.verify.noneYet")}</p>
          ) : null}
          {canWrite ? (
            <form
              action={startCheckAction.bind(null, lang, ws, site.id)}
              className="flex flex-col gap-3"
            >
              <label className={FIELD_CLASS}>
                {t("sites.verify.title")}
                <select
                  name="method"
                  defaultValue="dns_txt"
                  className="box-border h-11 w-full rounded-prism-input border border-prism-border bg-prism-bg px-3 text-base text-prism-fg"
                >
                  {METHODS.map((m) => (
                    <option key={m} value={m}>
                      {t(`sites.verify.method.${m}`)}
                    </option>
                  ))}
                </select>
              </label>
              <Button type="submit" className="self-start">
                {t(site.status === "verified" ? "sites.verify.reverify" : "sites.verify.start")}
              </Button>
            </form>
          ) : (
            <p className="text-sm text-prism-muted">{t("sites.viewerHint")}</p>
          )}
        </section>
      )}
      {canWrite && !archived ? (
        <section className="flex flex-col gap-3 rounded-prism-card border border-prism-border p-5">
          <p className="text-sm text-prism-muted">{t("sites.detail.archiveNote")}</p>
          <form action={archiveSiteAction.bind(null, lang, ws, site.id)}>
            <Button type="submit" variant="danger" size="sm">
              {t("sites.detail.archive")}
            </Button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
