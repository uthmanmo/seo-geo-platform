import { translate } from "@seo-geo/i18n";
import type { AppLocale } from "../lib/locale";

const FAQ_ITEMS = ["free", "credits", "annual", "arabic", "privacy", "signup"] as const;

export function HomeFaq({ lang, signupOpen }: { lang: AppLocale; signupOpen: boolean }) {
  const t = (key: string): string => translate(lang, key);
  return (
    <section
      aria-labelledby="home-faq-title"
      className="box-border mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 py-12 text-prism-fg"
    >
      <h2 data-reveal="0" id="home-faq-title" className="m-0 text-2xl font-semibold">
        {t("marketing.faq.title")}
      </h2>
      {FAQ_ITEMS.map((item) => (
        <details
          key={item}
          className="rounded-prism-card border border-prism-border bg-prism-bg px-4 py-3"
        >
          <summary className="cursor-pointer rounded-sm py-2 font-semibold hover:text-prism-accent motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-prism-accent">
            {t(`marketing.faq.${item}.question`)}
          </summary>
          <p className="m-0 py-2 text-prism-muted">
            {t(`marketing.faq.${item}.${item === "signup" && signupOpen ? "open" : "answer"}`)}
          </p>
        </details>
      ))}
    </section>
  );
}
