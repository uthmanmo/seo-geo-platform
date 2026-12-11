import { Braces, Lightbulb, ScanSearch, Sparkles, TrendingUp } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { translate } from "@seo-geo/i18n";
import type { AppLocale } from "../lib/locale";
import { DomainInput } from "./domain-input";
import { PrismSignal } from "./prism-signal";
import "./home-motion.css";

export interface ToolCard {
  readonly key: "audit" | "ai" | "keywords" | "rank" | "schema";
  readonly icon: LucideIcon;
  readonly href: string;
}

/**
 * The five free-tool cards. Owner decision (2026-12-10, see docs/product/owner-decisions-2026-12-10-home-v3.md):
 * all five show, with no availability labels. None may link to a 404: the site audit goes to
 * /free-audit, the rest go to the sign-up step (login while sign-up is paused).
 */
export function toolCards(lang: AppLocale, signupHref: string): readonly ToolCard[] {
  return [
    { key: "audit", icon: ScanSearch, href: `/${lang}/free-audit` },
    { key: "ai", icon: Sparkles, href: signupHref },
    { key: "keywords", icon: Lightbulb, href: signupHref },
    { key: "rank", icon: TrendingUp, href: signupHref },
    { key: "schema", icon: Braces, href: signupHref },
  ];
}

/** White hero: chip, H1, subtitle, domain input, note and the five tool cards. The heading and cards are readable before the optional entrance. */
export function HomeHero({ lang, signupHref }: { lang: AppLocale; signupHref: string }) {
  const t = (key: string): string => translate(lang, key);
  return (
    <section
      aria-labelledby="home-hero-title"
      className="prism-home-hero box-border bg-prism-bg px-4 py-14 text-prism-fg"
    >
      <div className="prism-home-hero__inner">
        <div className="flex min-w-0 flex-col items-start gap-5 text-start">
          <span className="rounded-prism-pill bg-prism-accent-soft px-3 py-1 text-sm font-medium text-prism-fg">
            {t("marketing.hero.chip")}
          </span>
          <h1 id="home-hero-title" className="m-0 text-4xl font-semibold leading-tight md:text-5xl">
            {t("marketing.freeAudit.title")}
          </h1>
          <p className="m-0 max-w-xl text-lg text-prism-muted">
            {t("marketing.freeAudit.subtitle")}
          </p>
          <div className="w-full max-w-xl text-start">
            <DomainInput
              target={`/${lang}/free-audit`}
              id="home-domain"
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
        <PrismSignal />
      </div>
      <ul className="mx-auto mt-10 grid w-full max-w-5xl list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 lg:grid-cols-5">
        {toolCards(lang, signupHref).map((card, i) => (
          <li key={card.key} className="flex" data-reveal={i}>
            <a
              href={card.href}
              className="prism-home-tool box-border flex w-full flex-col gap-2 rounded-prism-card border border-prism-border bg-prism-bg p-4 text-start text-prism-fg no-underline shadow-prism-card transition duration-200 ease-prism hover:border-prism-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-prism-accent motion-reduce:transition-none"
            >
              <card.icon aria-hidden="true" size={22} className="shrink-0 text-prism-accent" />
              <span className="font-semibold">{t(`marketing.tools.${card.key}.title`)}</span>
              <span className="text-sm text-prism-muted">
                {t(`marketing.tools.${card.key}.body`)}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
