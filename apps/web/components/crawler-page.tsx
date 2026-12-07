import type { Metadata } from "next";
import { translate } from "@seo-geo/i18n";
import type { AppLocale } from "../lib/locale";
import { crawlerInfo } from "../lib/crawler-info";
import { legalPagesApproved } from "../lib/legal";

const SECTIONS = [
  "purpose",
  "scope",
  "fetches",
  "notDo",
  "robots",
  "rate",
  "block",
  "verify",
] as const;

/** Title, and noindex until the owner approves the public pages (same switch as the legal pages). */
export function crawlerMetadata(lang: AppLocale): Metadata {
  return {
    title: translate(lang, "crawler.title"),
    ...(legalPagesApproved() ? {} : { robots: { index: false, follow: false } }),
  };
}

/** The crawler information page. The name comes from the environment and has no default. */
export function CrawlerPage({ lang }: { lang: AppLocale }) {
  const t = (key: string): string => translate(lang, key);
  const info = crawlerInfo();
  return (
    <main id="main" className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-10 text-prism-fg">
      {legalPagesApproved() ? null : (
        <p
          role="note"
          className="m-0 rounded-prism-input border border-prism-border bg-prism-track p-4 text-sm"
        >
          {t("legal.banner")}
        </p>
      )}
      <h1 className="m-0 text-3xl font-semibold">{t("crawler.title")}</h1>
      <p className="m-0">{t("crawler.status")}</p>
      <section className="flex flex-col gap-2">
        <h2 className="m-0 text-lg font-semibold">{t("crawler.name.label")}</h2>
        {info.name === null ? (
          <p className="m-0 text-prism-muted">{t("crawler.name.unset")}</p>
        ) : (
          <p className="m-0 font-mono" dir="ltr">
            {info.name}
          </p>
        )}
        {info.userAgent === null ? null : (
          <>
            <h3 className="m-0 text-base font-semibold">{t("crawler.ua.label")}</h3>
            <p className="m-0 font-mono text-sm" dir="ltr">
              {info.userAgent}
            </p>
          </>
        )}
      </section>
      {SECTIONS.map((s) => (
        <section key={s} className="flex flex-col gap-2">
          <h2 className="m-0 text-lg font-semibold">{t(`crawler.${s}.title`)}</h2>
          <p className="m-0">{t(`crawler.${s}.body`)}</p>
        </section>
      ))}
      <section className="flex flex-col gap-2">
        <h2 className="m-0 text-lg font-semibold">{t("crawler.contact.title")}</h2>
        <p className="m-0 text-prism-muted">{t("crawler.contact.body")}</p>
      </section>
    </main>
  );
}
