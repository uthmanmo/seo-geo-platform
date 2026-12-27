import { randomUUID } from "node:crypto";
import { AREAS, messageKeyFor } from "@seo-geo/core/audit-report";
import { DEFAULT_AUDIT_PAGE_LIMITS } from "@seo-geo/credits";
import { formatNumber, translate, translateRaw } from "@seo-geo/i18n";
import { hasRole, isUuid } from "@seo-geo/tenancy";
import Link from "next/link";
import { notFound } from "next/navigation";
import { resolveLocale } from "../../../../../../../../lib/locale";
import { getLedger } from "../../../../../../../../lib/credits-service";
import { readNumbering } from "../../../../../../../../lib/settings-data";
import { getSiteAudit } from "../../../../../../../../lib/sites-service";
import { siteLabel } from "../../../../../../../../lib/site-label";
import { runFailureKey } from "../../../../../../../../lib/sites-view";
import { getWorkspaceContext } from "../../../../../../../../lib/workspace-context";
import { Button } from "../../../../../../../../components/ui/button";
import { Notice, PageFrame, Section } from "../../../../../../../../components/ui/card";
import { CircleCheck } from "lucide-react";
import { cancelAuditAction, setWeeklyAuditAction, startAuditAction } from "./actions";
import {
  AreaCards,
  AreaIcon,
  AuditSummary,
  FindingGuide,
  FixFirst,
  SeverityBadgeRow,
  SeverityStrip,
  findingEdge,
} from "./audit-results";

const ERRORS = [
  "forbidden",
  "site_not_verified",
  "active_run_exists",
  "rate_limited",
  "invalid",
  "generic",
] as const;
const NOTICES = ["started", "existing", "cancelFinished", "weeklyOn", "weeklyOff"] as const;

// P1-05. Owners and admins can start an audit on a verified site and cancel a waiting or running
// one. Starting only creates the run: nothing is crawled before the crawl switch is on (owner
// decision), so a waiting run says so plainly. Statuses come from the database. No number here is
// invented, and there is no progress bar: only the real page count.
export default async function AuditPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; ws: string; siteId: string }>;
  searchParams?: Promise<{
    error?: string;
    notice?: string;
    before?: string | string[];
    auditRun?: string | string[];
  }>;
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
    audit = await getSiteAudit(workspace.userId, workspace.workspaceId, siteId, {
      before: query?.before,
      auditRun: query?.auditRun,
    });
  } catch {
    return (
      <PageFrame title={t("audit.page.title")}>
        <Notice tone="error">{t("sites.error.generic")}</Notice>
      </PageFrame>
    );
  }
  if (audit === null) notFound();
  const { site, run, runs, report, history, historical } = audit;
  // The plan limit shown here is not a confirmed worker reservation. A failed balance read
  // hides the balance line rather than showing a wrong number.
  const cap = DEFAULT_AUDIT_PAGE_LIMITS[audit.plan];
  const digits = await readNumbering();
  const fmt = (n: number): string => formatNumber(n, lang, digits);
  let balance: number | null;
  try {
    const read = historical ? null : await getLedger().balance(workspace.workspaceId);
    balance = read !== null && Number.isSafeInteger(read) && read >= 0 ? read : null;
  } catch {
    balance = null;
  }
  const charged = audit.creditsCharged;
  const knownCharge = typeof charged === "number" && Number.isSafeInteger(charged) && charged >= 0;
  const canWrite = hasRole(workspace.role, "admin");
  const archived = site.status === "archived";
  const cancellationPending = run?.status === "running" && run.cancellationPending;
  const active = run?.status === "queued" || run?.status === "running";
  const canStart = canWrite && site.status === "verified" && !active;
  const pagePath = `/${lang}/w/${ws}/sites/${site.id}/audit`;
  return (
    <PageFrame title={t("audit.page.title")} width="5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/${lang}/w/${ws}/sites/${site.id}`}
          className="text-sm text-prism-muted no-underline hover:text-prism-fg"
        >
          {t("sites.detail.back")}
        </Link>
        <p dir="auto" className="text-sm text-prism-muted">
          {siteLabel(site.domain)}
        </p>
      </div>
      {historical || error === undefined ? null : (
        <Notice tone="error">{t(`audit.page.error.${error}`)}</Notice>
      )}
      {historical || notice === undefined ? null : (
        <Notice tone="ok">{t(`audit.page.notice.${notice}`)}</Notice>
      )}
      {historical ? (
        <p className="text-sm">
          <Link href={pagePath} prefetch={false}>
            {t("audit.page.history.latestReport")}
          </Link>
        </p>
      ) : (
        <Section id="start" title={t("audit.page.start")}>
          {canWrite && site.status === "verified" && !active ? (
            <div className="flex flex-col gap-1 text-sm">
              <p className="m-0 text-prism-fg">
                {knownCharge
                  ? translateRaw(lang, "audit.page.cost.listedLimitAndCharge")
                      .replace("{n}", fmt(charged))
                      .replace("{cap}", fmt(cap))
                  : translateRaw(lang, "audit.page.cost.listedLimitOnly").replace(
                      "{cap}",
                      fmt(cap),
                    )}
              </p>
              <p className="m-0 text-prism-muted">{t("audit.page.cost.reserveAtRun")}</p>
              {balance === null ? null : (
                <p className="m-0 text-prism-muted">
                  {translateRaw(lang, "audit.page.cost.balance").replace("{balance}", fmt(balance))}
                </p>
              )}
              {balance !== null && balance < cap ? (
                <p className="m-0 text-prism-warn">
                  {translateRaw(lang, "audit.page.cost.balanceBelowListedLimit").replace(
                    "{cap}",
                    fmt(cap),
                  )}
                </p>
              ) : null}
            </div>
          ) : null}
          {archived ? (
            <p className="text-sm text-prism-muted">{t("sites.detail.archiveNote")}</p>
          ) : canWrite ? (
            <form
              action={startAuditAction.bind(null, lang, ws, site.id)}
              className="flex flex-col gap-3"
            >
              <input type="hidden" name="key" value={randomUUID()} />
              <Button type="submit" disabled={!canStart} className="self-start">
                {t("audit.page.start")}
              </Button>
              <p className="text-sm text-prism-muted">
                {t(
                  site.status !== "verified"
                    ? "audit.page.needsVerification"
                    : "audit.page.startHint",
                )}
              </p>
            </form>
          ) : (
            <p className="text-sm text-prism-muted">{t("audit.page.viewerHint")}</p>
          )}
          {canWrite && site.status === "verified" ? (
            <form
              action={setWeeklyAuditAction.bind(null, lang, ws, site.id)}
              className="flex flex-col gap-1"
            >
              <input type="hidden" name="enabled" value={site.weeklyAuditEnabled ? "0" : "1"} />
              <Button type="submit" variant="secondary" className="self-start">
                {t(
                  site.weeklyAuditEnabled
                    ? "audit.page.schedule.turnOff"
                    : "audit.page.schedule.turnOn",
                )}
              </Button>
              <p className="m-0 text-sm text-prism-muted">
                {t(site.weeklyAuditEnabled ? "audit.page.schedule.on" : "audit.page.schedule.off")}
              </p>
            </form>
          ) : null}
          {canWrite && active && !cancellationPending ? (
            <form action={cancelAuditAction.bind(null, lang, ws, site.id)}>
              <input type="hidden" name="runId" value={run.id} />
              <Button type="submit" variant="secondary">
                {t("audit.page.cancel")}
              </Button>
            </form>
          ) : null}
          <p>
            {/* A document navigation discards the client router cache for this status read. */}
            <a
              href={pagePath}
              className="text-sm text-prism-muted no-underline hover:text-prism-fg"
            >
              {t("audit.page.refresh")}
            </a>
          </p>
        </Section>
      )}
      {run === null ? (
        <Section id="empty" title={t("audit.page.empty.title")}>
          <p className="text-sm text-prism-muted">
            {t(
              site.status === "pending" ? "audit.page.needsVerification" : "audit.page.empty.body",
            )}
          </p>
        </Section>
      ) : run.status === "queued" ? (
        <div role="status" className="flex flex-col gap-1">
          <p className="font-medium">{t("audit.page.queued")}</p>
          <p className="text-sm text-prism-muted">{t("audit.page.queuedNote")}</p>
        </div>
      ) : run.status === "running" ? (
        <div role="status" className="flex flex-col gap-1">
          <p className="font-medium">
            {t(cancellationPending ? "audit.page.notice.cancelRequested" : "audit.page.running")}
          </p>
          {run.pagesFound > 0 ? (
            <p className="text-sm text-prism-muted">
              {t("audit.page.pagesChecked")}: {fmt(run.pagesFound)}
            </p>
          ) : null}
        </div>
      ) : run.status === "canceled" ? (
        <p role="status" className="text-sm text-prism-muted">
          {t("audit.page.canceled")}
        </p>
      ) : run.status === "failed" ? (
        <Section id="failed" title={t("audit.page.failed.title")}>
          <Notice tone="error">{t(runFailureKey(run.failureCode))}</Notice>
        </Section>
      ) : report === null ? null : (
        <Section
          id="report"
          title={t(historical ? "audit.page.history.savedResult" : "audit.page.results")}
        >
          <AuditSummary
            t={t}
            fmt={fmt}
            report={report}
            pagesChecked={run.pagesFound}
            total={audit.total}
            truncated={audit.truncated}
            extra={
              <>
                {typeof audit.creditsCharged !== "number" ? null : (
                  <div>
                    <dt className="text-prism-muted">{t("audit.page.creditsUsed")}</dt>
                    <dd className="m-0 text-lg font-semibold">{fmt(audit.creditsCharged)}</dd>
                  </div>
                )}
                {run.finishedAt === null ? null : (
                  <div>
                    <dt className="text-prism-muted">{t("audit.page.finishedAt")}</dt>
                    <dd dir="ltr" className="m-0 text-lg font-semibold">
                      {run.finishedAt.toISOString().slice(0, 16).replace("T", " ")} UTC
                    </dd>
                  </div>
                )}
              </>
            }
          />
          {audit.truncated ? <Notice tone="ok">{t("audit.page.partialCoverage")}</Notice> : null}
          {audit.diff === null ? null : (
            <div className="flex flex-col gap-2 rounded-prism-card border border-prism-border bg-prism-bg p-5">
              <h3 className="m-0 text-base font-semibold">{t("audit.page.diff.title")}</h3>
              <p className="m-0 text-sm text-prism-muted">
                {translateRaw(lang, "audit.page.diff.summary")
                  .replace("{pagesBefore}", fmt(audit.diff.pagesBefore))
                  .replace("{pagesAfter}", fmt(audit.diff.pagesAfter))
                  .replace("{totalBefore}", fmt(audit.diff.totalBefore))
                  .replace("{totalAfter}", fmt(audit.diff.totalAfter))}
              </p>
              {audit.diff.newCodes.length === 0 && audit.diff.resolvedCodes.length === 0 ? (
                <p className="m-0 text-sm text-prism-muted">{t("audit.page.diff.none")}</p>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {audit.diff.newCodes.length === 0 ? null : (
                    <div className="flex flex-col gap-1">
                      <p className="m-0 text-sm font-medium">{t("audit.page.diff.new")}</p>
                      <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm text-prism-muted">
                        {audit.diff.newCodes.map((c) => (
                          <li key={c.code}>
                            {t(messageKeyFor(c.code))} — {t("audit.page.pagesAffected")}:{" "}
                            {fmt(c.pages)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {audit.diff.resolvedCodes.length === 0 ? null : (
                    <div className="flex flex-col gap-1">
                      <p className="m-0 text-sm font-medium">{t("audit.page.diff.resolved")}</p>
                      <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm text-prism-muted">
                        {audit.diff.resolvedCodes.map((c) => (
                          <li key={c.code}>
                            {t(messageKeyFor(c.code))} — {t("audit.page.pagesAffected")}:{" "}
                            {fmt(c.pages)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          {report.groups.length === 0 && !audit.truncated ? (
            <p className="flex items-center gap-2 text-sm text-prism-muted">
              <CircleCheck className="size-5 text-prism-accent" aria-hidden="true" />
              {t("audit.page.noFindings")}
            </p>
          ) : (
            <>
              {audit.truncated ? null : (
                <>
                  <SeverityStrip t={t} fmt={fmt} report={report} />
                  <FixFirst t={t} fmt={fmt} report={report} />
                  <AreaCards t={t} fmt={fmt} report={report} />
                </>
              )}
              {AREAS.map((area) => {
                const inArea = report.groups.filter((g) => g.area === area);
                if (inArea.length === 0) return null;
                return (
                  <section
                    key={area}
                    aria-labelledby={`area-${area}`}
                    className="flex flex-col gap-2"
                  >
                    <h3
                      id={`area-${area}`}
                      className="flex scroll-mt-4 items-center gap-2 text-base font-semibold"
                    >
                      <AreaIcon area={area} />
                      {t(`audit.area.${area}`)}
                    </h3>
                    <ul className="m-0 flex list-none flex-col gap-2 p-0">
                      {inArea.map((g) => (
                        <li
                          key={g.code}
                          className={`flex flex-col gap-1 rounded-prism-input border border-s-4 border-prism-border p-3 text-sm ${findingEdge(g.severity)}`}
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <SeverityBadgeRow t={t} severity={g.severity} />
                            <span>{t(g.messageKey)}</span>
                            <span className="text-prism-muted">
                              {t("audit.page.pagesAffected")}: {fmt(g.pages)}
                            </span>
                          </div>
                          <FindingGuide t={t} messageKey={g.messageKey} />
                          {g.sampleUrls.length === 0 ? null : (
                            <details>
                              <summary className="cursor-pointer text-prism-muted">
                                {t("audit.page.examples")}
                              </summary>
                              <ul className="m-0 list-none p-0 pt-1">
                                {g.sampleUrls.map((u) => (
                                  <li key={u} dir="ltr" className="break-all">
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
              {report.severityProvisional ? (
                <p className="text-sm text-prism-muted">{t("audit.page.provisional")}</p>
              ) : null}
            </>
          )}
        </Section>
      )}
      {history === null || (runs.length === 0 && !history.pastFirstPage) ? null : (
        <Section id="audit-history" title={t("audit.page.history.browseTitle")}>
          {runs.length === 0 ? (
            <p>{t("audit.page.history.noOlder")}</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
              {runs.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2">
                  <strong>
                    {t(
                      r.cancellationPending
                        ? "audit.page.notice.cancelRequested"
                        : `audit.page.status.${r.status}`,
                    )}
                  </strong>{" "}
                  <span className="text-prism-muted">{t("audit.page.history.requested")}: </span>
                  <bdi dir="ltr">
                    <time id={`audit-requested-${r.id}`} dateTime={r.createdAt.toISOString()}>
                      {r.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC
                    </time>
                  </bdi>{" "}
                  {(r.status === "running" || r.status === "queued") &&
                  r.pagesFound === 0 ? null : (
                    <span className="text-prism-muted">
                      {t("audit.page.history.pages")}: {fmt(r.pagesFound)}
                    </span>
                  )}
                  {r.status === "completed" && !(historical && run?.id === r.id) ? (
                    <Link
                      prefetch={false}
                      aria-describedby={`audit-requested-${r.id}`}
                      href={`${pagePath}?${new URLSearchParams({ auditRun: r.id, ...(history.before === undefined ? {} : { before: history.before }) })}#report-title`}
                    >
                      {t("audit.page.history.openReport")}
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-3 text-sm">
            {history.pastFirstPage ? (
              <Link prefetch={false} href={`${pagePath}#audit-history-title`}>
                {t("audit.page.history.newest")}
              </Link>
            ) : null}
            {history.older === null ? null : (
              <Link
                prefetch={false}
                href={`${pagePath}?${new URLSearchParams({ before: history.older })}#audit-history-title`}
              >
                {t("audit.page.history.older")}
              </Link>
            )}
          </div>
        </Section>
      )}
    </PageFrame>
  );
}
