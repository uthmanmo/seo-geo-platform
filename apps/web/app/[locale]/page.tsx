import { translate } from "@seo-geo/i18n";
import { notFound } from "next/navigation";
import { RadarSweep } from "../../../../packages/ui/motion/radar-sweep";
import { MarketingHero } from "../../../../packages/ui/patterns/marketing-hero";
import { resolveLocale } from "../../lib/locale";
import { marketingSignupHref } from "../../lib/marketing";

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  const lang = resolved.lang;
  const signup = marketingSignupHref(lang);
  return (
    <main id="main">
      <MarketingHero
        brand={<bdi>رصد {/* jsx-literal:allow brand lockup */}</bdi>}
        title={translate(lang, "trial.lp.title")}
        startFree={translate(lang, "marketing.cta.startFree")}
        startHref={signup}
        checkSite={translate(lang, "marketing.cta.checkSite")}
        checkHref={signup}
        visual={<RadarSweep label={translate(lang, "marketing.illustrationLabel")} />}
      />
    </main>
  );
}
