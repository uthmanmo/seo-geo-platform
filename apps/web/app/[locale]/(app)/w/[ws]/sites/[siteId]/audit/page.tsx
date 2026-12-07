import { randomUUID } from "node:crypto";
import { AREAS } from "@seo-geo/core/audit-report";
import { translate } from "@seo-geo/i18n";
import { hasRole, isUuid } from "@seo-geo/tenancy";
import Link from "next/link";
import { notFound } from "next/navigation";
import { resolveLocale } from "../../../../../../../../lib/locale";
import { getSiteAudit } from "../../../../../../../../lib/sites-service";
import { runFailureKey } from "../../../../../../../../lib/sites-view";
import { getWorkspaceContext } from "../../../../../../../../lib/workspace-context";
import { Button } from "../../../../../../../../components/ui/button";
import { cancelAuditAction, startAuditAction } from "./actions";

const ERRORS = [
  "forbidden",
  "site_not_verified",
  "active_run_exists",
  "rate_limited",
  "invalid",
  "generic",
] as const;
const NOTICES = ["started", "existing", "cancelRequested", "cancelFinished"] as const;

// P1-05. Owners and admins can start an audit on a verified site and cancel a waiting or running
// one. Starting only creates the run: nothing is crawled before the crawl switch is on (owner
// decision), so a waiting run says so plainly. Statuses come from the database. No number here is
// invented, and there is no progress bar: only the real page count.
export default async function AuditPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; ws: string; siteId: string }>;
  searchParams?: Promise<{ error?: string; notice?: string }>;
}): Promise<React.ReactNode> {
  const { locale, ws, siteId } = await params;
  const query = await searchParams;
  const error = ERRORS.find((e) => e === query?.error);
  const notice = NOTICES.find((n) => n === query?.notice);
  const resolved = resolveLocale(locale);
  if (resolved === null || !isUuid(siteId)) notFound();
  const lang = resolved.lang;
  const t = (key: string): string => translate(lang, key);
  const workspace = await getWorkspaceContext(ws);
  let audit;
  try {
    audit = await getSiteAudit(workspace.userId, workspace.workspaceId, siteId);
  } catch {
    return (
      <div>
        <h1>{t("audit.page.title")}</h1>
        <p role="alert">{t("sites.error.generic")}</p>
      </div>
    );
  }
  if (audit === null) notFound();
  const { site, run, runs, report } = audit;
  const canWrite = hasRole(workspace.role, "admin");
  const active = run?.status === "queued" || run?.status === "running";
  const canStart = canWrite && site.status === "verified" && !active;
  const pagePath = `/${lang}/w/${ws}/sites/${site.id}/audit`;
  return (
    <div>
      <p>
        <Link href={`/${lang}/w/${ws}/sites/${site.id}`}>{t("sites.detail.back")}</Link>
      </p>
      <h1>{t("audit.page.title")}</h1>
      <p dir="ltr">{site.domain}</p>
      {error === undefined ? null : <p role="alert">{t(`audit.page.error.${error}`)}</p>}
      {notice === undefined ? null : <p role="status">{t(`audit.page.notice.${notice}`)}</p>}
      <section aria-label={t("audit.page.start")}>
        {canWrite ? (
          <form action={startAuditAction.bind(null, lang, ws, site.id)}>
            <input type="hidden" name="key" value={randomUUID()} />
            <Button type="submit" disabled={!canStart}>
              {t("audit.page.start")}
            </Button>
            <p>
              {t(
                site.status !== "verified"
                  ? "audit.page.needsVerification"
                  : "audit.page.startHint",
              )}
            </p>
          </form>
        ) : (
          <p>{t("audit.page.viewerHint")}</p>
        )}
        {canWrite && active ? (
          <form action={cancelAuditAction.bind(null, lang, ws, site.id)}>
            <input type="hidden" name="runId" value={run.id} />
            <Button type="submit" variant="secondary">
              {t("audit.page.cancel")}
            </Button>
          </form>
        ) : null}
        <p>
          <Link href={pagePath}>{t("audit.page.refresh")}</Link>
        </p>
      </section>
      {run === null ? (
        <section>
          <h2>{t("audit.page.empty.title")}</h2>
          <p>
            {t(
              site.status === "verified" ? "audit.page.empty.body" : "audit.page.needsVerification",
            )}
          </p>
        </section>
      ) : run.status === "queued" ? (
        <div role="status">
          <p>{t("audit.page.queued")}</p>
          <p>{t("audit.page.queuedNote")}</p>
        </div>
      ) : run.status === "running" ? (
        <div role="status">
          <p>{t("audit.page.running")}</p>
          <p>
            {t("audit.page.pagesChecked")}: {run.pagesFound}
          </p>
        </div>
      ) : run.status === "canceled" ? (
        <p>{t("audit.page.canceled")}</p>
      ) : run.status === "failed" ? (
        <section>
          <h2>{t("audit.page.failed.title")}</h2>
          <p role="alert">{t(runFailureKey(run.failureCode))}</p>
        </section>
      ) : report === null ? null : (
        <section>
          <dl>
            <dt>{t("audit.page.pagesChecked")}</dt>
            <dd>{run.pagesFound}</dd>
            <dt>{t("audit.page.pagesWithFindings")}</dt>
            <dd>{report.pagesWithFindings}</dd>
            <dt>{t("audit.page.totalFindings")}</dt>
            <dd>{audit.total}</dd>
            {run.finishedAt === null ? null : (
              <>
                <dt>{t("audit.page.finishedAt")}</dt>
                <dd dir="ltr">{run.finishedAt.toISOString().slice(0, 16).replace("T", " ")} UTC</dd>
              </>
            )}
          </dl>
          {report.groups.length === 0 ? (
            <p>{t("audit.page.noFindings")}</p>
          ) : (
            <>
              {audit.truncated ? <p role="status">{t("audit.page.partial")}</p> : null}
              {AREAS.map((area) => {
                const inArea = report.groups.filter((g) => g.area === area);
                if (inArea.length === 0) return null;
                return (
                  <section key={area} aria-labelledby={`area-${area}`}>
                    <h3 id={`area-${area}`}>{t(`audit.area.${area}`)}</h3>
                    <ul>
                      {inArea.map((g) => (
                        <li key={g.code}>
                          <strong>{t(`audit.severity.${g.severity}`)}</strong> {t(g.messageKey)}{" "}
                          <span>
                            {t("audit.page.pagesAffected")}: {g.pages}
                          </span>
                          {g.sampleUrls.length === 0 ? null : (
                            <details>
                              <summary>{t("audit.page.examples")}</summary>
                              <ul>
                                {g.sampleUrls.map((u) => (
                                  <li key={u} dir="ltr">
                                    {u}
                                  </li>
                                ))}
                              </ul>
                            </details>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
              {report.severityProvisional ? <p>{t("audit.page.provisional")}</p> : null}
            </>
          )}
        </section>
      )}
      {runs.length < 2 ? null : (
        <section aria-labelledby="audit-history">
          <h2 id="audit-history">{t("audit.page.history.title")}</h2>
          <ul>
            {runs.map((r) => (
              <li key={r.id}>
                <strong>{t(`audit.page.status.${r.status}`)}</strong>{" "}
                <span>{t("audit.page.history.requested")}: </span>
                <bdi dir="ltr">
                  {r.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC
                </bdi>{" "}
                <span>
                  {t("audit.page.history.pages")}: {r.pagesFound}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
