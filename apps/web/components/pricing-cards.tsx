import { translate, translateRaw } from "@seo-geo/i18n";
import Link from "next/link";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { PricingPeriod, PeriodPrice } from "./pricing-period";
import type { AppLocale } from "../lib/locale";
import {
  annualPriceUsd,
  MONTHLY_USD,
  PAID_PLANS,
  PLAN_FEATURES,
  type PriceGroup,
  type PlanFeatureRow,
} from "../lib/pricing";

export function PricingCards({
  lang,
  visitorGroup,
  signupHref,
  idPrefix,
  PlanHeading,
}: {
  lang: AppLocale;
  visitorGroup: PriceGroup;
  signupHref: string;
  idPrefix: string;
  PlanHeading: "h2" | "h3";
}) {
  const t = (key: string): string => translate(lang, key);
  const featureText = (row: PlanFeatureRow): string => {
    const raw = translateRaw(lang, `pricing.features.${row.key}`);
    if (row.value === undefined) return raw;
    return raw.replace("{count}", String(row.value)).replace("{months}", String(row.value));
  };
  return (
    <>
      <section
        aria-labelledby={`${idPrefix}-free-title`}
        className="flex flex-col gap-3 rounded-prism-card border border-prism-border bg-prism-bg p-5 shadow-prism-card sm:p-6"
      >
        <PlanHeading id={`${idPrefix}-free-title`} className="text-lg font-semibold">
          {t("pricing.free.name")}
        </PlanHeading>
        <p className="m-0">{t("pricing.free.body")}</p>
        <div className="flex flex-col gap-1 text-sm text-prism-muted">
          <p className="m-0 font-semibold text-prism-fg">{t("pricing.freeLimits.title")}</p>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            <li>{t("pricing.freeLimits.site")}</li>
            <li>{t("pricing.freeLimits.audit")}</li>
            <li>{t("pricing.freeLimits.results")}</li>
            <li>{t("pricing.freeLimits.locked")}</li>
          </ul>
        </div>
        <Button asChild className="self-start no-underline">
          <Link href={signupHref}>{t("pricing.cta")}</Link>
        </Button>
      </section>
      <PricingPeriod
        monthly={t("pricing.period.monthly")}
        annual={t("pricing.period.annual")}
        label={t("pricing.title")}
      >
        <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-3">
          {PAID_PLANS.map((plan) => (
            <li
              key={plan}
              id={`${idPrefix}-${plan}`}
              className="scroll-mt-20 flex flex-col gap-4 rounded-prism-card border border-prism-border bg-prism-bg p-5 shadow-prism-card sm:p-6"
            >
              <PlanHeading className="m-0 text-xl font-semibold">
                {t(`pricing.plans.${plan}`)}
              </PlanHeading>
              <PeriodPrice
                monthly={MONTHLY_USD[visitorGroup][plan]}
                annual={annualPriceUsd(MONTHLY_USD[visitorGroup][plan])}
                perMonth={t("pricing.perMonth")}
                perYear={t("pricing.period.perYear")}
              />
              <Button asChild variant="secondary" className="self-start no-underline">
                <Link href={signupHref}>{t("pricing.cta")}</Link>
              </Button>
              <div className="flex flex-col gap-2 border-t border-prism-border pt-4">
                <p className="m-0 text-sm font-semibold">{t("pricing.features.title")}</p>
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {PLAN_FEATURES[plan].map((row) => (
                    <li
                      key={row.key}
                      className={`flex items-start gap-2 text-sm leading-6 ${row.included ? "" : "text-prism-muted"}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`font-semibold ${row.included ? "text-prism-accent" : "text-prism-muted"}`}
                      >
                        {row.included ? "✓" : "✗"}
                      </span>
                      <span className="sr-only">
                        {row.included
                          ? t("pricing.features.included")
                          : t("pricing.features.excluded")}
                      </span>
                      <span>{featureText(row)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ul>
      </PricingPeriod>
      <p className="m-0 flex items-center gap-2 text-sm text-prism-muted">
        <Badge>{t("pricing.period.creditSummary")}</Badge>
      </p>
      <p className="m-0 text-sm text-prism-muted">{t("pricing.trackingLimits")}</p>
    </>
  );
}
