import { translate, translateRaw } from "@seo-geo/i18n";
import { hasRole } from "@seo-geo/tenancy";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "../../../../../../components/ui/badge";
import { Button } from "../../../../../../components/ui/button";
import { Notice, PageFrame, Section } from "../../../../../../components/ui/card";
import { readNumbering } from "../../../../../../lib/settings-data";
import { readBalanceLabel } from "../../../../../../lib/credits-balance";
import { getLedger } from "../../../../../../lib/credits-service";
import { resolveLocale } from "../../../../../../lib/locale";
import { listWorkspaceSites } from "../../../../../../lib/sites-service";
import { siteLabel } from "../../../../../../lib/site-label";
import { statusKey } from "../../../../../../lib/sites-view";
import { nextAction, todaySteps, type TodayStepKey } from "../../../../../../lib/today-view";
import { getWorkspaceService } from "../../../../../../lib/tenancy-service";
import { getWorkspaceContext } from "../../../../../../lib/workspace-context";

const STEP_KEY: Record<TodayStepKey, string> = {
  account: "today.checklist.account",
  verify: "today.checklist.verify",
  workspace: "today.checklist.workspace",
  site: "today.checklist.site",
  invite: "today.checklist.invite",
};

export default async function TodayPage({
  params,
}: {
  params: Promise<{ locale: string; ws: string }>;
}): Promise<React.ReactNode> {
  const { locale, ws } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  const lang = resolved.lang;
  const t = (key: string): string => translate(lang, key);
  const workspace = await getWorkspaceContext(ws);
  let sites;
  let memberCount;
  try {
    sites = (await listWorkspaceSites(workspace.userId, workspace.workspaceId)).filter(
      (s) => s.status !== "archived",
    );
    memberCount = (
      await getWorkspaceService().listMembersNamed(workspace.userId, workspace.workspaceId)
    ).length;
  } catch {
    return (
      <PageFrame title={t("nav.today")}>
        <Notice tone="error">{t("today.error.card")}</Notice>
      </PageFrame>
    );
  }
  const facts = { siteCount: sites.length, memberCount };
  const steps = todaySteps(facts);
  const done = steps.filter((s) => s.done).length;
  // Viewers and members cannot add sites or invite people, so they get no call to action.
  const action = hasRole(workspace.role, "admin")
    ? nextAction({ ...facts, hasVerifiedSite: sites.some((site) => site.status === "verified") })
    : null;
  const pendingSite =
    action === "verifySite" ? sites.find((site) => site.status === "pending") : undefined;
  const credits = await readBalanceLabel(
    workspace.workspaceId,
    lang,
    (id) => getLedger().balance(id),
    await readNumbering(),
  );
  const progress = translateRaw(lang, "today.checklist.progress")
    .replace("{done}", String(done))
    .replace("{total}", String(steps.length));
  const base = `/${lang}/w/${ws}`;
  const next =
    action === "addSite"
      ? { href: `${base}/sites`, label: "sites.addForm.submit", detail: "today.nba.addSite" }
      : action === "invite"
        ? { href: `${base}/members`, label: "members.title", detail: "today.nba.invite" }
        : pendingSite
          ? {
              href: `${base}/sites/${pendingSite.id}`,
              label: "sites.verify.title",
              detail: "audit.page.needsVerification",
            }
          : null;
  return (
    <PageFrame title={t("nav.today")}>
      {next === null ? null : (
        <Section id="nba" title={t("today.nba.title")}>
          <p className="m-0 text-prism-fg">{t(next.detail)}</p>
          <Button asChild className="self-start no-underline">
            <Link href={next.href}>{t(next.label)}</Link>
          </Button>
        </Section>
      )}
      <Section id="checklist" title={t("today.checklist.title")} hint={progress}>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {steps.map((step) => (
            <li key={step.key} className="flex items-center justify-between gap-3">
              <span>{t(STEP_KEY[step.key])}</span>
              <Badge tone={step.done ? "accent" : "neutral"}>
                <span aria-hidden="true">{step.done ? "✓" : "–"}</span>
                <span className="sr-only">
                  {step.done ? t("today.checklist.done") : t("today.checklist.pending")}
                </span>
              </Badge>
            </li>
          ))}
        </ul>
      </Section>
      <Section id="sites" title={t("sites.title")}>
        {sites.length === 0 ? (
          <p className="m-0 text-sm text-prism-muted">{t("empty.sites")}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {sites.map((site) => (
              <li key={site.id}>
                <Link
                  href={`${base}/sites/${site.id}`}
                  dir="ltr"
                  className="flex items-center justify-between gap-3 text-prism-fg no-underline hover:underline"
                >
                  <span className="font-medium" dir="auto">
                    {siteLabel(site.domain)}
                  </span>
                  <Badge tone={site.status === "verified" ? "accent" : "neutral"} dir="auto">
                    {t(statusKey(site.status))}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
      {credits === null ? null : (
        <Section id="credits" title={t("credits.title")}>
          <p data-balance={credits.balanceLabel} className="m-0 text-prism-fg">
            {credits.balanceLabel}
          </p>
        </Section>
      )}
      <Section id="team" title={t("today.team.title")}>
        <p className="m-0 text-prism-fg">
          {t("members.title")}: {String(memberCount)}
        </p>
      </Section>
    </PageFrame>
  );
}
