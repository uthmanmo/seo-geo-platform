import { translate } from "@seo-geo/i18n";
import { ClipboardList, Globe, MapPin, ScanSearch, Sparkles, TrendingUp } from "lucide-react";
import type { AppLocale } from "../lib/locale";
import { DomainInput } from "./domain-input";
import { HomeFacts } from "./home-facts";
import { SampleAudit } from "./sample-audit";
import { SampleWalkthrough } from "./sample-walkthrough";
import { Button } from "./ui/button";

const STEPS = [Globe, ScanSearch, ClipboardList] as const;
const FEATURES = [TrendingUp, Sparkles, MapPin] as const;
const SHELL = "box-border mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-10 text-prism-fg";
const GRID = "m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-3";
const CARD =
  "flex min-w-0 flex-col gap-3 rounded-prism-card border border-prism-border bg-prism-bg p-5";

export function HomeContent({ lang }: { lang: AppLocale }) {
  const t = (key: string) => translate(lang, `marketing.homeV3.${key}`);
  return (
    <>
      <section className={SHELL} aria-labelledby="home-steps-title">
        <h2 data-reveal="0" id="home-steps-title" className="m-0 text-2xl font-semibold">
          {t("steps.title")}
        </h2>
        <ol className={GRID}>
          {STEPS.map((Icon, i) => (
            <li className={CARD} key={i} data-reveal={i}>
              <div className="flex items-center gap-2 text-prism-accent" aria-hidden="true">
                <Icon size={22} />
                {i + 1}
              </div>
              <h3 className="m-0 font-semibold">{t(`steps.step${String(i + 1)}.title`)}</h3>
              <p className="m-0 text-prism-muted">{t(`steps.step${String(i + 1)}.body`)}</p>
            </li>
          ))}
        </ol>
      </section>
      <section className={SHELL} aria-labelledby="home-sample-title">
        <div className={`${CARD} p-4 sm:p-6`}>
          <span className="w-fit rounded-prism-pill bg-prism-accent-soft px-3 py-1 text-sm font-medium text-prism-fg">
            {t("sample.label")}
          </span>
          <h2 data-reveal="0" id="home-sample-title" className="m-0 text-2xl font-semibold">
            {t("sample.title")}
          </h2>
          <p className="m-0 text-prism-muted">{t("sample.body")}</p>
          <SampleAudit lang={lang} />
          <SampleWalkthrough lang={lang} />
          <Button asChild className="self-start no-underline">
            <a href="#home-domain">{t("sample.run")}</a>
          </Button>
        </div>
      </section>
      <section className={SHELL} aria-labelledby="home-features-title">
        <h2 data-reveal="0" id="home-features-title" className="m-0 text-2xl font-semibold">
          {t("features.title")}
        </h2>
        <ul className={GRID}>
          {FEATURES.map((Icon, i) => (
            <li className={CARD} key={i} data-reveal={i}>
              <Icon aria-hidden="true" size={22} className="text-prism-accent" />
              <h3 className="m-0 font-semibold">{t(`features.card${String(i + 1)}.title`)}</h3>
              <p className="m-0 text-prism-muted">{t(`features.card${String(i + 1)}.body`)}</p>
              <svg
                aria-hidden="true"
                viewBox="0 0 120 25"
                className="mt-auto h-7 w-32 max-w-full stroke-prism-accent"
                fill="none"
                strokeWidth="2"
              >
                <polyline
                  points={
                    [
                      "1,21 20,19 39,21 58,12 77,14 96,8 119,5",
                      "1,19 20,20 39,11 58,15 77,8 96,10 119,4",
                      "1,21 20,17 39,18 58,17 77,10 96,13 119,6",
                    ][i]
                  }
                />
              </svg>
              <span className="text-xs text-prism-muted">{t("sample.label")}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className={SHELL} aria-labelledby="home-use-title">
        <h2 data-reveal="0" id="home-use-title" className="m-0 text-2xl font-semibold">
          {t("audience.title")}
        </h2>
        <ul className={GRID}>
          {["basic", "agency", "pro"].map((plan, i) => (
            <li className={CARD} key={plan} data-reveal={i}>
              <h3 className="m-0 font-semibold">{t(`audience.${plan}.title`)}</h3>
              <p className="m-0 text-prism-muted">{t(`audience.${plan}.body`)}</p>
              <a
                className="mt-auto w-fit text-prism-fg underline underline-offset-4"
                href={`/${lang}/pricing#page-pricing-${plan}`}
              >
                {translate(lang, `pricing.plans.${plan}`)}
              </a>
            </li>
          ))}
        </ul>
      </section>
      <section className={SHELL} aria-labelledby="home-stats-title">
        <h2 data-reveal="0" id="home-stats-title" className="m-0 text-2xl font-semibold">
          {t("stats.title")}
        </h2>
        <HomeFacts
          facts={[
            { value: 1, label: t("stats.site") },
            { value: 2, label: t("stats.languages") },
            { value: 0, label: t("stats.card") },
          ]}
        />
      </section>
      <section className={SHELL} aria-labelledby="home-trust-title">
        <h2 data-reveal="0" id="home-trust-title" className="m-0 text-2xl font-semibold">
          {t("trust.title")}
        </h2>
        <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2">
          {["crawl", "privacy", "method", "ai"].map((key, i) => (
            <li className={CARD} key={key} data-reveal={i}>
              <h3 className="m-0 font-semibold">{t(`trust.${key}.title`)}</h3>
              <p className="m-0 text-prism-muted">{t(`trust.${key}.body`)}</p>
              {key === "crawl" ? (
                <a
                  className="w-fit text-prism-fg underline underline-offset-4"
                  href={`/${lang}/crawler`}
                >
                  {translate(lang, "marketing.site.footer.crawler")}
                </a>
              ) : null}
              {key === "privacy" ? (
                <div className="flex flex-wrap gap-3">
                  <a
                    className="text-prism-fg underline underline-offset-4"
                    href={`/${lang}/privacy`}
                  >
                    {translate(lang, "marketing.site.footer.privacy")}
                  </a>
                  <a className="text-prism-fg underline underline-offset-4" href={`/${lang}/terms`}>
                    {translate(lang, "marketing.site.footer.terms")}
                  </a>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

export function HomeFinalCta({ lang }: { lang: AppLocale }) {
  const t = (key: string) => translate(lang, key);
  return (
    <section className={`${SHELL} items-center text-center`} aria-labelledby="home-final-title">
      <div className="box-border flex w-full flex-col items-center gap-4 rounded-prism-card bg-prism-accent-soft p-5 sm:p-8">
        <h2 data-reveal="0" id="home-final-title" className="m-0 text-2xl font-semibold">
          {t("marketing.homeV3.finalTitle")}
        </h2>
        <div className="w-full max-w-xl text-start">
          <DomainInput
            target={`/${lang}/free-audit`}
            id="home-final-domain"
            labels={{
              label: t("marketing.freeAudit.label"),
              placeholder: t("marketing.freeAudit.placeholder"),
              submit: t("marketing.freeAudit.submit"),
              invalid: t("marketing.freeAudit.invalid"),
            }}
          />
        </div>
        <p className="m-0 text-sm text-prism-muted">{t("pricing.free.body")}</p>
      </div>
    </section>
  );
}
