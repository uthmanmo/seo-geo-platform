import { translate } from "@seo-geo/i18n";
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
  PRICE_GROUPS,
  priceGroupForCountry,
} from "../../../lib/pricing";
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
  // The middleware forwards the platform-detected visitor country; absent means unknown, and the
  // approved fallback group is "us" (docs/STATE.md, 2026-12-08).
  const visitorGroup = priceGroupForCountry((await headers()).get("x-visitor-country"));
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
          <Link href={marketingSignupHref(lang)}>{t("pricing.cta")}</Link>
        </Button>
      </section>
      <div
        role="region"
        aria-label={t("pricing.caption")}
        // reason: a scrollable region must be reachable by keyboard.
        tabIndex={0}
        className="overflow-x-auto rounded-prism-card border border-prism-border shadow-prism-card outline-offset-2 focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
      >
        <table className="w-full min-w-[40rem] border-collapse text-start">
          <caption className="sr-only">{t("pricing.caption")}</caption>
          <thead>
            <tr className="bg-prism-track">
              <th scope="col" className="p-4 text-start text-sm font-semibold">
                {t("pricing.plan")}
              </th>
              {PRICE_GROUPS.map((group) => (
                <th key={group} scope="col" className="p-4 text-start text-sm font-semibold">
                  <span className="flex flex-col items-start gap-1">
                    {t(`pricing.groups.${group}`)}
                    {group === visitorGroup ? <Badge>{t("pricing.yourGroup")}</Badge> : null}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PAID_PLANS.map((plan) => (
              <tr key={plan} className="border-t border-prism-border">
                <th scope="row" className="p-4 text-start font-semibold">
                  {t(`pricing.plans.${plan}`)}
                </th>
                {PRICE_GROUPS.map((group) => (
                  <td key={group} className="p-4">
                    <span className="text-xl font-semibold">
                      {formatUsd(MONTHLY_USD[group][plan])}
                    </span>{" "}
                    <span className="text-sm text-prism-muted">{t("pricing.perMonth")}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="m-0 flex items-center gap-2 text-sm text-prism-muted">
        <Badge>{t("pricing.limits")}</Badge>
      </p>
    </main>
  );
}
