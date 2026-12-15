import type { Area, AuditReport, Severity } from "@seo-geo/core/audit-report";
import { AREAS } from "@seo-geo/core/audit-report";
import {
  Globe,
  Info,
  Lightbulb,
  CircleCheck,
  CircleDot,
  MessageCircleQuestion,
  Mic,
  OctagonAlert,
  Search,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import type { ReactNode } from "react";

type T = (key: string) => string;
type FormatCount = (value: number) => string;

const SEVERITIES: readonly Severity[] = ["high", "medium", "low", "info"];

// Colour comes from the v4 tokens only. Text is always fg or muted (warn and accent-2 fail AA as
// text on white), so the severity colour lives in the icon chip, the start border and the bar.
const SEV = {
  high: {
    Icon: OctagonAlert,
    chip: "bg-prism-danger/10 text-prism-danger",
    edge: "border-s-prism-danger",
    bar: "bg-prism-danger",
  },
  medium: {
    Icon: TriangleAlert,
    chip: "bg-prism-warn/20 text-prism-fg",
    edge: "border-s-prism-warn",
    bar: "bg-prism-warn",
  },
  low: {
    Icon: Info,
    chip: "bg-prism-accent-soft text-prism-accent",
    edge: "border-s-prism-accent",
    bar: "bg-prism-accent",
  },
  info: {
    Icon: CircleDot,
    chip: "bg-prism-track text-prism-muted",
    edge: "border-s-prism-border",
    bar: "bg-prism-muted",
  },
} as const;

const AREA_ICON = {
  seo: Search,
  geo: Globe,
  aeo: MessageCircleQuestion,
  voice: Mic,
  trust: ShieldCheck,
} as const;

/** Ring: share of checked pages with no high-severity finding. Plain counts, no formula. */
function HealthRing({
  good,
  total,
  fmt,
}: {
  good: number;
  total: number;
  fmt: FormatCount;
}): ReactNode {
  const r = 44;
  const c = 2 * Math.PI * r;
  const share = total === 0 ? 0 : good / total;
  const goodLabel = fmt(good);
  const totalLabel = fmt(total);
  return (
    <div
      className="relative size-28 shrink-0"
      role="img"
      aria-label={`${goodLabel} / ${totalLabel}`}
    >
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="9" className="stroke-prism-track" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={`${String(share * c)} ${String(c)}`}
          className="stroke-prism-accent"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" dir="ltr">
        <span className="text-xl font-semibold leading-none">{goodLabel}</span>
        <span className="text-xs text-prism-muted">/ {totalLabel}</span>
      </div>
    </div>
  );
}

export function AuditSummary({
  t,
  fmt,
  report,
  pagesChecked,
  total,
  truncated = false,
  extra,
}: {
  t: T;
  fmt: FormatCount;
  report: AuditReport;
  pagesChecked: number;
  total: number;
  truncated?: boolean;
  extra: ReactNode;
}): ReactNode {
  const good = Math.max(0, pagesChecked - report.pagesWithHigh);
  const stats: [string, number][] = [
    [t("audit.page.pagesChecked"), pagesChecked],
    ...(truncated
      ? []
      : [[t("audit.page.pagesWithFindings"), report.pagesWithFindings] as [string, number]]),
    [t("audit.page.totalFindings"), total],
  ];
  return (
    <div className="flex flex-col gap-5 rounded-prism-card bg-prism-accent-soft p-5 sm:flex-row sm:items-center sm:p-6">
      {truncated ? null : <HealthRing good={good} total={pagesChecked} fmt={fmt} />}
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <p className="m-0 text-base font-semibold">
          {t(truncated ? "audit.page.partialSummaryTitle" : "audit.page.healthTitle")}
        </p>
        <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
          {stats.map(([label, value]) => (
            <div key={label}>
              <dt className="text-prism-muted">{label}</dt>
              <dd className="m-0 text-lg font-semibold">{fmt(value)}</dd>
            </div>
          ))}
          {extra}
        </dl>
      </div>
    </div>
  );
}

export function SeverityStrip({
  t,
  report,
  fmt,
}: {
  t: T;
  report: AuditReport;
  fmt: FormatCount;
}): ReactNode {
  return (
    <section aria-labelledby="sev-title" className="flex flex-col gap-3">
      <h3 id="sev-title" className="text-base font-semibold">
        {t("audit.page.severityTitle")}
      </h3>
      <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-4">
        {SEVERITIES.map((s) => {
          const { Icon, chip, bar } = SEV[s];
          return (
            <li
              key={s}
              className="relative flex items-center gap-3 overflow-hidden rounded-prism-input border border-prism-border bg-prism-bg p-3"
            >
              <span className={`absolute inset-x-0 top-0 h-1 ${bar}`} aria-hidden="true" />
              <span
                className={`flex size-9 shrink-0 items-center justify-center rounded-full ${chip}`}
              >
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <span className="flex flex-col">
                <span className="text-xl font-semibold leading-tight">
                  {fmt(report.bySeverity[s])}
                </span>
                <span className="text-sm text-prism-muted">{t(`audit.severity.${s}`)}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function AreaCards({
  t,
  report,
  fmt,
}: {
  t: T;
  report: AuditReport;
  fmt: FormatCount;
}): ReactNode {
  return (
    <section aria-labelledby="areas-title" className="flex flex-col gap-3">
      <h3 id="areas-title" className="text-base font-semibold">
        {t("audit.page.areasTitle")}
      </h3>
      <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
        {AREAS.map((area: Area) => {
          const Icon = AREA_ICON[area];
          const groups = report.groups.filter((g) => g.area === area);
          const counts: Record<Severity, number> = { high: 0, medium: 0, low: 0, info: 0 };
          for (const g of groups) counts[g.severity] += g.pages;
          const sum = SEVERITIES.reduce((n, s) => n + counts[s], 0);
          const clean = groups.length === 0;
          const worst = SEVERITIES.find((s) => counts[s] > 0);
          return (
            <li key={area} className="flex">
              <a
                href={clean ? undefined : `#area-${area}`}
                className="flex min-w-0 flex-1 flex-col gap-3 rounded-prism-input border border-prism-border bg-prism-bg p-4 text-prism-fg no-underline"
              >
                <span className="flex items-center gap-3">
                  <span
                    className={`flex size-9 shrink-0 items-center justify-center rounded-full ${
                      clean || worst === undefined
                        ? "bg-prism-accent-soft text-prism-accent"
                        : SEV[worst].chip
                    }`}
                  >
                    {clean ? (
                      <CircleCheck className="size-5" aria-hidden="true" />
                    ) : (
                      <Icon className="size-5" aria-hidden="true" />
                    )}
                  </span>
                  <span className="text-sm font-semibold">{t(`audit.area.${area}`)}</span>
                </span>
                {clean ? (
                  <span className="text-sm text-prism-muted">{t("audit.page.areaClean")}</span>
                ) : (
                  <>
                    <span className="text-lg font-semibold">{fmt(sum)}</span>
                    <span
                      className="flex h-2 w-full overflow-hidden rounded-full bg-prism-track"
                      aria-hidden="true"
                    >
                      {SEVERITIES.map((s) =>
                        counts[s] === 0 ? null : (
                          <span
                            key={s}
                            className={SEV[s].bar}
                            style={{ width: `${String((counts[s] / sum) * 100)}%` }}
                          />
                        ),
                      )}
                    </span>
                  </>
                )}
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The few groups touching the most pages among the high-severity ones. Real counts only. */
export function FixFirst({
  t,
  report,
  fmt,
}: {
  t: T;
  report: AuditReport;
  fmt: FormatCount;
}): ReactNode {
  const top = report.groups
    .filter((g) => g.severity === "high")
    .sort((a, b) => b.pages - a.pages)
    .slice(0, 3);
  if (top.length === 0) return null;
  const { Icon, chip } = SEV.high;
  return (
    <section aria-labelledby="fix-first-title" className="flex flex-col gap-3">
      <h3 id="fix-first-title" className="text-base font-semibold">
        {t("audit.page.fixFirst")}
      </h3>
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {top.map((g) => (
          <li
            key={g.code}
            className="flex items-center gap-3 rounded-prism-input border border-prism-border bg-prism-bg p-3 text-sm"
          >
            <span
              className={`flex size-8 shrink-0 items-center justify-center rounded-full ${chip}`}
            >
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">{t(g.messageKey)}</span>
            <span className="shrink-0 text-prism-muted">
              {t("audit.page.pagesAffected")}: {fmt(g.pages)}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function SeverityBadgeRow({ t, severity }: { t: T; severity: Severity }): ReactNode {
  const { Icon, chip } = SEV[severity];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-prism-pill px-2.5 py-0.5 text-xs font-medium ${chip}`}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {t(`audit.severity.${severity}`)}
    </span>
  );
}

/** Why it matters and how to fix, for one finding group. Text is looked up by the finding's own key
 * (the audit.finding prefix becomes audit.guide), so a code without guidance shows nothing. */
export function FindingGuide({ t, messageKey }: { t: T; messageKey: string }): ReactNode {
  const code = messageKey.replace("audit.finding.", "");
  if (code === "unknown" || code === messageKey) return null;
  return (
    <details className="mt-1">
      <summary className="flex cursor-pointer items-center gap-1.5 text-prism-accent">
        <Lightbulb className="size-4" aria-hidden="true" />
        {t("audit.page.guideToggle")}
      </summary>
      <dl className="m-0 mt-2 flex flex-col gap-2 rounded-prism-input bg-prism-accent-soft p-3">
        <div>
          <dt className="font-semibold">{t("audit.page.why")}</dt>
          <dd className="m-0 text-prism-muted">{t(`audit.guide.${code}.why`)}</dd>
        </div>
        <div>
          <dt className="font-semibold">{t("audit.page.fix")}</dt>
          <dd className="m-0 text-prism-muted">{t(`audit.guide.${code}.fix`)}</dd>
        </div>
      </dl>
    </details>
  );
}

export function findingEdge(severity: Severity): string {
  return SEV[severity].edge;
}

export function AreaIcon({ area }: { area: Area }): ReactNode {
  const Icon = AREA_ICON[area];
  return <Icon className="size-5 text-prism-accent" aria-hidden="true" />;
}
