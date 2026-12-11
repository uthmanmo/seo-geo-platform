import { MarketingMotion } from "../../components/marketing-motion";
import { translate } from "@seo-geo/i18n";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { PricingCards } from "../../components/pricing-cards";
import { HomeContent, HomeFinalCta } from "../../components/home-content";
import { HomeFaq } from "../../components/home-faq";
import { RadarSection } from "../../components/radar-section";
import { HomeHero } from "../../components/home-hero";
import { resolveLocale } from "../../lib/locale";
import { priceGroupForCountry } from "../../lib/pricing";
import { publicSignupOpen } from "../../lib/legal";
import { marketingSignupHref } from "../../lib/marketing";
import { homeJsonLd, publicMetadata } from "../../lib/public-metadata";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const resolved = resolveLocale((await params).locale);
  return resolved === null ? {} : publicMetadata(resolved.lang, "home");
}

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  const lang = resolved.lang;
  // The CSP only allows scripts that carry this request's nonce, JSON-LD included.
  const requestHeaders = await headers();
  const nonce = requestHeaders.get("x-nonce") ?? undefined;
  const visitorGroup = priceGroupForCountry(requestHeaders.get("x-visitor-country"));
  const signupOpen = publicSignupOpen();
  const signup = marketingSignupHref(lang, signupOpen);
  return (
    <main id="main">
      <MarketingMotion depth />
      <script
        type="application/ld+json"
        nonce={nonce}
        // JSON-LD built by homeJsonLd: name and URL only, `<` escaped.
        dangerouslySetInnerHTML={{ __html: homeJsonLd(lang) }}
      />
      <HomeHero lang={lang} signupHref={signup} />
      <RadarSection lang={lang} signupHref={signup} liveDemoHref={`/${lang}/sample-report`} />
      <HomeContent lang={lang} />
      <section
        aria-labelledby="home-pricing-title"
        className="box-border mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-12 text-prism-fg"
      >
        <h2 data-reveal="0" id="home-pricing-title" className="text-2xl font-semibold">
          {translate(lang, "pricing.title")}
        </h2>
        <p data-reveal="1" className="m-0 text-prism-muted">
          {translate(lang, "pricing.period.intro")}
        </p>
        <PricingCards
          lang={lang}
          visitorGroup={visitorGroup}
          signupHref={signup}
          idPrefix="home-pricing"
          PlanHeading="h3"
        />
      </section>
      <HomeFaq lang={lang} signupOpen={signupOpen} />
      <HomeFinalCta lang={lang} />
    </main>
  );
}
