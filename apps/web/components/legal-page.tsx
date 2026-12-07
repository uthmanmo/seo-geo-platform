import type { Metadata } from "next";
import { translate } from "@seo-geo/i18n";
import type { AppLocale } from "../lib/locale";
import { legalPagesApproved, type LegalKind } from "../lib/legal";
import draftText from "../content/legal-draft-ar.json";

/** Title, and noindex until the owner approves the legal text. */
export function legalMetadata(lang: AppLocale, kind: LegalKind): Metadata {
  return {
    title: translate(lang, `legal.${kind}.title`),
    ...(legalPagesApproved() ? {} : { robots: { index: false, follow: false } }),
  };
}

interface DraftSection {
  title: string;
  paragraphs: string[];
}

/**
 * The legal pages. The text is the owner draft of Dec 7 (Arabic only), reduced by
 * scripts/build-legal-content.mjs to what can be shown: paragraphs that still need facts from the
 * owner are left out and the section keeps a pending line. No text is written here.
 */
export function LegalPage({ lang, kind }: { lang: AppLocale; kind: LegalKind }) {
  const t = (key: string): string => translate(lang, key);
  const draft = !legalPagesApproved();
  const sections: DraftSection[] = kind === "contact" ? [] : draftText[kind];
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
      {kind !== "contact" ? (
        <p className="m-0 text-sm text-prism-muted">{t("legal.arabicOnly")}</p>
      ) : null}
      {kind === "contact" ? (
        <p className="m-0">{t("legal.contact.body")}</p>
      ) : (
        <div lang="ar" dir="rtl" className="flex flex-col gap-6">
          {sections.map((s) => (
            <section key={s.title} className="flex flex-col gap-2">
              <h2 className="m-0 text-lg font-semibold">{s.title}</h2>
              {s.paragraphs.length === 0 ? (
                <p className="m-0 text-prism-muted">{translate("ar", "legal.pending")}</p>
              ) : (
                s.paragraphs.map((p) => (
                  <p key={p} className="m-0">
                    {p}
                  </p>
                ))
              )}
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
