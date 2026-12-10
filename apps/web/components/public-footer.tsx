import type { ReactNode } from "react";
import { translate } from "@seo-geo/i18n";
import type { AppLocale } from "../lib/locale";
import { footerColumns } from "../lib/public-nav";

/** Public footer: product and legal columns, language switch and theme toggle. */
export function PublicFooter({
  lang,
  controls,
  logo,
}: {
  lang: AppLocale;
  controls: ReactNode;
  logo: ReactNode;
}) {
  return (
    <footer
      aria-label={translate(lang, "marketing.site.footer.label")}
      className="border-t border-prism-border bg-prism-bg text-prism-fg"
    >
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div className="flex flex-col gap-3">
          <a
            href={`/${lang}`}
            title={translate(lang, "marketing.site.home")}
            className="self-start rounded-prism-button text-lg font-semibold text-prism-fg"
          >
            {logo}
          </a>
        </div>
        {footerColumns(lang).map((column) => (
          <nav key={column.key} aria-labelledby={`footer-${column.key}`}>
            <h2 id={`footer-${column.key}`} className="mb-3 text-sm font-semibold">
              {translate(lang, `marketing.site.footer.${column.key}`)}
            </h2>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {column.links.map((link) => (
                <li key={link.key}>
                  <a
                    href={link.href}
                    className="text-sm text-prism-muted transition hover:text-prism-fg motion-reduce:transition-none"
                  >
                    {translate(
                      lang,
                      column.key === "product" && link.key !== "sampleReport"
                        ? `marketing.site.nav.${link.key}`
                        : `marketing.site.footer.${link.key}`,
                    )}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
        <div>
          <h2 className="mb-3 text-sm font-semibold">
            {translate(lang, "marketing.site.footer.language")}
          </h2>
          <div className="flex items-center gap-2">{controls}</div>
        </div>
      </div>
      <div className="mx-auto max-w-6xl border-t border-prism-border px-4 py-4 text-sm text-prism-muted">
        {translate(lang, "marketing.site.footer.rights")}
      </div>
    </footer>
  );
}
