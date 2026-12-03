import type { ReactNode } from "react";
import { translate } from "@seo-geo/i18n";
import localFont from "next/font/local";
import { notFound } from "next/navigation";
import { BilingualLockup } from "../../components/bilingual-lockup";
import { LocaleSwitcher } from "../../components/locale-switcher";
import { resolveLocale } from "../../lib/locale";
import "../../../../packages/ui/dist-css/tokens.css";
import "../../../../packages/ui/styles/base.css";

const plex = localFont({
  src: [
    { path: "../fonts/ibm-plex-sans-arabic-latin-400.woff2", weight: "400", style: "normal" },
    { path: "../fonts/ibm-plex-sans-arabic-arabic-400.woff2", weight: "400", style: "normal" },
  ],
  display: "swap",
  variable: "--font-plex",
  adjustFontFallback: false,
});

export function generateStaticParams(): { locale: string }[] {
  return [{ locale: "ar" }, { locale: "en" }];
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}): Promise<ReactNode> {
  const { locale } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) {
    notFound();
  }
  return (
    <html lang={resolved.lang} dir={resolved.dir} className={plex.variable}>
      <body>
        <a className="skip" href="#main">
          {translate(resolved.lang, "nav.skipToContent")}
        </a>
        <header>
          <BilingualLockup />
          <LocaleSwitcher
            locale={resolved.lang}
            label={translate(resolved.lang, "i18n.switcher.label")}
          />
        </header>
        {children}
      </body>
    </html>
  );
}
