import type { Metadata } from "next";
import { translate } from "@seo-geo/i18n";
import type { AppLocale } from "../lib/locale";
import { legalPagesApproved, PRIVACY_SECTIONS, TERMS_SECTIONS, type LegalKind } from "../lib/legal";

/** Title, and noindex until the owner approves the legal text. */
export function legalMetadata(lang: AppLocale, kind: LegalKind): Metadata {
  return {
    title: translate(lang, `legal.${kind}.title`),
    ...(legalPagesApproved() ? {} : { robots: { index: false, follow: false } }),
  };
}

/** The legal pages: headings from the catalog, no invented legal text. */
export function LegalPage({ lang, kind }: { lang: AppLocale; kind: LegalKind }) {
  const t = (key: string): string => translate(lang, key);
  const draft = !legalPagesApproved();
  const sections = kind === "terms" ? TERMS_SECTIONS : kind === "privacy" ? PRIVACY_SECTIONS : [];
  return (
    <main id="main" className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-10 text-prism-fg">
      {draft ? (
        <p
          role="note"
          className="m-0 rounded-prism-input border border-prism-border bg-prism-track p-4 text-sm"
        >
          {t("legal.banner")}
        </p>
      ) : null}
      <h1 className="m-0 text-3xl font-semibold">{t(`legal.${kind}.title`)}</h1>
      {kind === "contact" ? (
        <p className="m-0">{t("legal.contact.body")}</p>
      ) : (
        sections.map((s) => (
          <section key={s} className="flex flex-col gap-2">
            <h2 className="m-0 text-lg font-semibold">{t(`legal.${kind}.section.${s}`)}</h2>
            <p className="m-0 text-prism-muted">{t("legal.pending")}</p>
          </section>
        ))
      )}
    </main>
  );
}
