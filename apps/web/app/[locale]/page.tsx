import { translate } from "@seo-geo/i18n";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { RadarSweep } from "../../../../packages/ui/motion/radar-sweep";
import Link from "next/link";
import { Button } from "../../components/ui/button";
import { HomeHero } from "../../components/home-hero";
import { MarketingHero } from "../../../../packages/ui/patterns/marketing-hero";
import { resolveLocale } from "../../lib/locale";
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
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const signup = marketingSignupHref(lang, publicSignupOpen());
  return (
    <main id="main">
      <script
        type="application/ld+json"
        nonce={nonce}
        // JSON-LD built by homeJsonLd: name and URL only, `<` escaped.
        dangerouslySetInnerHTML={{ __html: homeJsonLd(lang) }}
      />
      <HomeHero lang={lang} signupHref={signup} />
      <MarketingHero
        headingLevel="h2"
        brand={<bdi>رصد {/* jsx-literal:allow brand lockup */}</bdi>}
        title={translate(lang, "trial.lp.title")}
        actions={
          <>
            <Button asChild>
              <Link href={signup} className="no-underline">
                {translate(lang, "marketing.cta.startFree")}
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href={signup} className="no-underline">
                {translate(lang, "marketing.cta.checkSite")}
              </Link>
            </Button>
          </>
        }
        visual={<RadarSweep label={translate(lang, "marketing.illustrationLabel")} />}
      />
      <section
        aria-labelledby="home-pricing-title"
        className="mx-auto flex w-full max-w-3xl flex-col items-center gap-3 px-4 py-12 text-center text-prism-fg"
      >
        <h2 id="home-pricing-title" className="text-2xl font-semibold">
          {translate(lang, "pricing.title")}
        </h2>
        <p className="m-0 text-prism-muted">{translate(lang, "pricing.intro")}</p>
        <p className="m-0">{translate(lang, "pricing.free.body")}</p>
        <Button asChild variant="secondary" className="no-underline">
          <Link href={`/${lang}/pricing`}>{translate(lang, "pricing.title")}</Link>
        </Button>
      </section>
    </main>
  );
}
