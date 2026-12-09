import { formatNumber, translate, translateRaw, type NumberingSystem } from "@seo-geo/i18n";
import type { UsageItem, UsageSummary } from "@seo-geo/credits";
import { Section } from "./ui/card";
import type { TrackingQuotaView } from "../lib/credits-service";

type Lang = "ar" | "en";

function fill(lang: Lang, key: string, values: Record<string, string>): string {
  let text = translateRaw(lang, key);
  for (const [name, value] of Object.entries(values)) text = text.replace(`{${name}}`, value);
  return text;
}

/** Customer usage view (docs/architecture/usage-view-design-2026-12-09.md). Server-rendered, no engine names. */
export function UsageView({
  lang,
  digits,
  summary,
  tracking,
  checks = null,
}: {
  lang: Lang;
  digits: NumberingSystem;
  summary: UsageSummary;
  tracking: TrackingQuotaView | "none" | null;
  /** Manual AI checks this month against the plan cap, or null when there is no cap to show. */
  checks?: { used: number; limit: number } | null;
}): React.ReactNode {
  const num = (n: number): string => formatNumber(n, lang, digits);
  const signed = (n: number): string =>
    new Intl.NumberFormat(lang, { numberingSystem: digits, signDisplay: "exceptZero" }).format(n);
  const day = (iso: string, style: "long" | "medium"): string =>
    new Intl.DateTimeFormat(lang, {
      numberingSystem: digits,
      dateStyle: style,
      timeZone: "UTC",
    }).format(new Date(iso));
  const resets = day(summary.resetsAt, "long");
  const a = summary.allowance;
  const planLeft = a === null ? 0 : a.remaining;
  const returnedTotal = summary.byAction.reduce((n, r) => n + r.returned, 0);
  const usedTotal = summary.byAction.reduce((n, r) => n + r.used - r.returned, 0);

  const itemLabel = (i: UsageItem): string => {
    if (i.type === "action")
      return translate(lang, `credits.usage.byAction.${i.action ?? "other"}`);
    const key = {
      plan_credits: "planCredits",
      purchase: "purchase",
      adjust: "adjust",
      expiry: "expiry",
    }[i.type];
    return translate(lang, `credits.usage.history.${key}`);
  };

  return (
    <>
      <Section id="credits-now" title={translate(lang, "credits.usage.now.title")}>
        <p className="m-0 text-3xl font-semibold" data-testid="balance">
          {num(summary.balance)}
        </p>
        <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm text-prism-muted">
          <li>{fill(lang, "credits.usage.now.plan", { count: num(planLeft) })}</li>
          <li>{fill(lang, "credits.usage.now.kept", { count: num(summary.keptCredits) })}</li>
          {summary.held > 0 ? (
            <li>{fill(lang, "credits.usage.now.held", { count: num(summary.held) })}</li>
          ) : null}
        </ul>
      </Section>

      <Section id="plan-credits" title={translate(lang, "credits.usage.allowance.title")}>
        {a === null ? (
          <p className="m-0 text-sm text-prism-muted">
            {translate(lang, "credits.usage.allowance.none")}
          </p>
        ) : (
          <>
            <p className="m-0 text-sm">
              {fill(lang, "credits.usage.allowance.summary", {
                granted: num(a.granted),
                used: num(a.used),
                remaining: num(a.remaining),
              })}
            </p>
            <div
              role="progressbar"
              aria-label={translate(lang, "credits.usage.allowance.bar")}
              aria-valuemin={0}
              aria-valuemax={a.granted}
              aria-valuenow={a.used}
              className="h-2 w-full overflow-hidden rounded-full bg-prism-border"
            >
              <div
                className="h-full bg-prism-accent"
                style={{
                  inlineSize: `${String(Math.min(100, Math.round((a.used / a.granted) * 100)))}%`,
                }}
              />
            </div>
            <p className="m-0 text-sm text-prism-muted">
              {fill(lang, "credits.usage.allowance.ends", { date: resets })}
            </p>
          </>
        )}
      </Section>

      <Section id="credits-by-action" title={translate(lang, "credits.usage.byAction.title")}>
        {summary.byAction.length === 0 ? (
          <p className="m-0 text-sm text-prism-muted">
            {translate(lang, "credits.usage.byAction.empty")}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="text-start text-prism-muted">
                  <th scope="col" className="py-2 pe-4 text-start font-medium">
                    {translate(lang, "credits.usage.byAction.action")}
                  </th>
                  <th scope="col" className="py-2 text-end font-medium">
                    {translate(lang, "credits.usage.byAction.credits")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {summary.byAction.map((r) => (
                  <tr key={r.action} className="border-t border-prism-border">
                    <td className="py-2 pe-4">
                      {translate(lang, `credits.usage.byAction.${r.action}`)}
                    </td>
                    <td className="py-2 text-end">{num(r.used)}</td>
                  </tr>
                ))}
                <tr className="border-t border-prism-border text-prism-muted">
                  <td className="py-2 pe-4">
                    {translate(lang, "credits.usage.byAction.returned")}
                  </td>
                  <td className="py-2 text-end">{signed(returnedTotal)}</td>
                </tr>
                <tr className="border-t border-prism-border font-semibold">
                  <td className="py-2 pe-4">{translate(lang, "credits.usage.byAction.total")}</td>
                  <td className="py-2 text-end">{num(usedTotal)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {tracking === null ? null : (
        <Section id="ai-tracking" title={translate(lang, "credits.usage.tracking.title")}>
          {tracking === "none" ? (
            <p className="m-0 text-sm text-prism-muted">
              {translate(lang, "credits.usage.tracking.notIncluded")}
            </p>
          ) : (
            <>
              <p className="m-0 text-sm text-prism-muted">
                {translate(lang, "credits.usage.tracking.included")}
              </p>
              <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
                <li>
                  {fill(lang, "credits.usage.tracking.prompts", {
                    used: num(tracking.prompts.used),
                    limit: num(tracking.prompts.limit),
                  })}
                </li>
                <li>
                  {fill(lang, "credits.usage.tracking.engines", {
                    used: num(tracking.engines.used),
                    limit: num(tracking.engines.limit),
                  })}
                </li>
              </ul>
              <p className="m-0 text-sm text-prism-muted">
                {fill(lang, "credits.usage.tracking.resets", { date: resets })}
              </p>
            </>
          )}
        </Section>
      )}

      {checks === null ? null : (
        <Section id="ai-checks" title={translate(lang, "credits.usage.checks.title")}>
          <p className="m-0 text-sm">
            {fill(lang, "credits.usage.checks.count", {
              used: num(checks.used),
              limit: num(checks.limit),
            })}
          </p>
          {checks.used >= checks.limit ? (
            <p className="m-0 text-sm font-medium" role="status">
              {fill(lang, "credits.usage.checks.reached", {
                limit: num(checks.limit),
                date: resets,
              })}
            </p>
          ) : checks.used * 5 >= checks.limit * 4 ? (
            <p className="m-0 text-sm font-medium" role="status">
              {fill(lang, "credits.usage.checks.near", {
                remaining: num(checks.limit - checks.used),
              })}
            </p>
          ) : null}
          <p className="m-0 text-sm text-prism-muted">
            {fill(lang, "credits.usage.checks.resets", { date: resets })}
          </p>
        </Section>
      )}

      <Section id="credits-history" title={translate(lang, "credits.usage.history.title")}>
        {summary.history.length === 0 ? (
          <p className="m-0 text-sm text-prism-muted">
            {translate(lang, "credits.usage.history.empty")}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="text-prism-muted">
                  <th scope="col" className="py-2 pe-4 text-start font-medium">
                    {translate(lang, "credits.usage.history.date")}
                  </th>
                  <th scope="col" className="py-2 pe-4 text-start font-medium">
                    {translate(lang, "credits.usage.history.what")}
                  </th>
                  <th scope="col" className="py-2 pe-4 text-end font-medium">
                    {translate(lang, "credits.usage.history.change")}
                  </th>
                  <th scope="col" className="py-2 text-start font-medium">
                    {translate(lang, "credits.usage.history.status")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {summary.history.map((i) => (
                  <tr key={i.id} className="border-t border-prism-border">
                    <td className="whitespace-nowrap py-2 pe-4">{day(i.at, "medium")}</td>
                    <td className="py-2 pe-4">{itemLabel(i)}</td>
                    <td className="py-2 pe-4 text-end">{signed(i.change)}</td>
                    <td className="py-2 text-prism-muted">
                      {i.status === undefined
                        ? null
                        : translate(lang, `credits.usage.history.status_${i.status}`)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </>
  );
}
