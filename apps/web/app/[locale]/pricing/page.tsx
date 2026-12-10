import { MarketingMotion } from "../../../components/marketing-motion";
import { translate } from "@seo-geo/i18n";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { PricingCards } from "../../../components/pricing-cards";
import { resolveLocale } from "../../../lib/locale";
import { priceGroupForCountry } from "../../../lib/pricing";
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
  // The middleware forwards the platform-detected visitor country; absent means unknown, and the
  // approved fallback group is "us" (docs/STATE.md, 2026-12-08).
  const visitorGroup = priceGroupForCountry((await headers()).get("x-visitor-country"));
  // Owner decision (docs/STATE.md, 2026-12-08): each visitor sees only their own country group's
  // prices. No comparison across country groups and no group name on the page.
  return (
    <main
      id="main"
      className="box-border mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-12 text-prism-fg"
    >
      <MarketingMotion />
      <header data-reveal="0" className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold">{t("pricing.title")}</h1>
        <p className="m-0 text-prism-muted">{t("pricing.period.intro")}</p>
      </header>
      <PricingCards
        lang={lang}
        visitorGroup={visitorGroup}
        signupHref={marketingSignupHref(lang, publicSignupOpen())}
        idPrefix="page-pricing"
        PlanHeading="h2"
      />
    </main>
  );
}
