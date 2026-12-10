import { translate, translateRaw } from "@seo-geo/i18n";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { resolveLocale } from "../../../lib/locale";
import {
  formatUsd,
  MONTHLY_USD,
  PAID_PLANS,
  PLAN_FEATURES,
  priceGroupForCountry,
  type PlanFeatureRow,
} from "../../../lib/pricing";
import { publicSignupOpen } from "../../../lib/legal";
import { marketingSignupHref } from "../../../lib/marketing";
import { publicMetadata } from "../../../lib/public-metadata";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const resolved = resolveLocale((await params).locale);
  return resolved === null ? {} : publicMetadata(resolved.lang, "pricing");
}

export default async function PricingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  const lang = resolved.lang;
  const t = (key: string): string => translate(lang, key);
  const featureText = (row: PlanFeatureRow): string => {
    const raw = translateRaw(lang, `pricing.features.${row.key}`);
    if (row.value === undefined) return raw;
    return raw.replace("{count}", String(row.value)).replace("{months}", String(row.value));
  };
  // The middleware forwards the platform-detected visitor country; absent means unknown, and the
  // approved fallback group is "us" (docs/STATE.md, 2026-12-08).
  const visitorGroup = priceGroupForCountry((await headers()).get("x-visitor-country"));
  // Owner decision (docs/STATE.md, 2026-12-08): each visitor sees only their own country group's
  // prices. No comparison across country groups and no group name on the page.
  return (
    <main
      id="main"
      className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-12 text-prism-fg"
    >
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold">{t("pricing.title")}</h1>
        <p className="m-0 text-prism-muted">{t("pricing.intro")}</p>
      </header>
      <section
        aria-labelledby="free-title"
        className="flex flex-col gap-3 rounded-prism-card border border-prism-border bg-prism-bg p-5 shadow-prism-card sm:p-6"
      >
        <h2 id="free-title" className="text-lg font-semibold">
          {t("pricing.free.name")}
        </h2>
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
          <Link href={marketingSignupHref(lang, publicSignupOpen())}>{t("pricing.cta")}</Link>
        </Button>
      </section>
      <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-3">
        {PAID_PLANS.map((plan) => (
          <li
            key={plan}
            className="flex flex-col gap-4 rounded-prism-card border border-prism-border bg-prism-bg p-5 shadow-prism-card sm:p-6"
          >
            <h2 className="m-0 text-xl font-semibold">{t(`pricing.plans.${plan}`)}</h2>
            <p className="m-0">
              <span className="text-3xl font-semibold">
                {formatUsd(MONTHLY_USD[visitorGroup][plan])}
              </span>{" "}
              <span className="text-sm text-prism-muted">{t("pricing.perMonth")}</span>
            </p>
            <Button asChild variant="secondary" className="self-start no-underline">
              <Link href={marketingSignupHref(lang, publicSignupOpen())}>{t("pricing.cta")}</Link>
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
      <p className="m-0 flex items-center gap-2 text-sm text-prism-muted">
        <Badge>{t("pricing.limits")}</Badge>
      </p>
      <p className="m-0 text-sm text-prism-muted">{t("pricing.trackingLimits")}</p>
    </main>
  );
}
