import { translate } from "@seo-geo/i18n";

const sections = [
  { id: "audit", title: "auditTitle", body: "auditBody" },
  { id: "coverage", title: "countsTitle", body: "countsBody" },
  { id: "ai", title: "aiTitle", body: "aiBody" },
  { id: "sources", title: "sourcesTitle", body: "sourcesBody" },
] as const;

/** Staged content only; no route, metadata, footer or publication. */
export function MeasurementMethodology({
  lang,
  direction,
}: {
  lang: Parameters<typeof translate>[0];
  direction: "ltr" | "rtl";
}) {
  const t = (key: string) => translate(lang, `methodology.${key}`);
  return (
    <article
      dir={direction}
      lang={lang}
      className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-4 text-prism-fg"
    >
      <header className="rounded-prism-card border border-prism-border bg-prism-accent-soft p-5 sm:p-7">
        <h1 className="m-0 text-3xl font-semibold leading-tight">{t("title")}</h1>
        <p className="mb-0 mt-3 max-w-prose leading-relaxed text-prism-fg">{t("intro")}</p>
      </header>
      {sections.map(({ id, title, body }) => (
        <section
          key={id}
          aria-labelledby={`measurement-${id}`}
          className="rounded-prism-card border border-prism-border bg-prism-bg p-5 sm:p-7"
        >
          <h2 id={`measurement-${id}`} className="m-0 text-lg font-semibold leading-snug">
            {t(title)}
          </h2>
          <p className="mb-0 mt-2 max-w-prose leading-relaxed text-prism-muted">{t(body)}</p>
        </section>
      ))}
    </article>
  );
}
