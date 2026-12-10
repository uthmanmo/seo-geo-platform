import type { Metadata } from "next";
import { translate } from "@seo-geo/i18n";
import type { AppLocale } from "../lib/locale";
import { legalPagesApproved, type LegalKind } from "../lib/legal";
import reviewDraft from "../content/legal-review-draft.json";

/** Title, and noindex until the owner approves the legal text. */
export function legalMetadata(lang: AppLocale, kind: LegalKind): Metadata {
  return {
    title: translate(lang, `legal.${kind}.title`),
    ...(legalPagesApproved() ? {} : { robots: { index: false, follow: false } }),
  };
}

/** Bilingual copy for review. The original owner draft remains preserved separately. */
export function LegalPage({ lang, kind }: { lang: AppLocale; kind: LegalKind }) {
  const t = (key: string): string => translate(lang, key);
  const draft = !legalPagesApproved();
  const sections = reviewDraft[lang][kind];
  return (
    <main
      id="main"
      lang={lang}
      dir={lang === "ar" ? "rtl" : "ltr"}
      className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-10 leading-relaxed text-prism-fg"
    >
      {draft ? (
        <p
          role="note"
          className="m-0 rounded-prism-input border border-prism-border bg-prism-track p-4 text-sm"
        >
          {t("legal.banner")}
        </p>
      ) : null}
      <h1 className="m-0 text-3xl font-semibold">{t(`legal.${kind}.title`)}</h1>
      <div className="flex flex-col gap-6">
        {sections.map((section) => (
          <section key={section.title} className="flex flex-col gap-2">
            <h2 className="m-0 text-lg font-semibold">{section.title}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph} className="m-0 text-prism-muted">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </div>
    </main>
  );
}
