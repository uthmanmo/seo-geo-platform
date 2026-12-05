import { AREAS } from "@seo-geo/core/audit-report";
import { translate } from "@seo-geo/i18n";
import { isUuid } from "@seo-geo/tenancy";
import Link from "next/link";
import { notFound } from "next/navigation";
import { resolveLocale } from "../../../../../../../../lib/locale";
import { getSiteAudit } from "../../../../../../../../lib/sites-service";
import { runFailureKey } from "../../../../../../../../lib/sites-view";
import { getWorkspaceContext } from "../../../../../../../../lib/workspace-context";

// Read-only. There is no start button: audits are not started from the screens yet, and nothing
// is crawled before the crawl switch is on (owner decision). No number here is invented.
export default async function AuditPage({
  params,
}: {
  params: Promise<{ locale: string; ws: string; siteId: string }>;
}): Promise<React.ReactNode> {
  const { locale, ws, siteId } = await params;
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
      <main id="main">
        <h1>{t("audit.page.title")}</h1>
        <p role="alert">{t("sites.error.generic")}</p>
      </main>
    );
  }
  if (audit === null) notFound();
  const { site, run, report } = audit;
  return (
    <main id="main">
      <p>
        <Link href={`/${lang}/w/${ws}/sites/${site.id}`}>{t("sites.detail.back")}</Link>
      </p>
      <h1>{t("audit.page.title")}</h1>
      <p dir="ltr">{site.domain}</p>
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
        <p role="status">{t("audit.page.queued")}</p>
      ) : run.status === "running" ? (
        <p role="status">{t("audit.page.running")}</p>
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
    </main>
  );
}
