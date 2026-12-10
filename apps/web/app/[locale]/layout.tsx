import type { ReactNode } from "react";
import { translate, translateRaw } from "@seo-geo/i18n";
import localFont from "next/font/local";
import { notFound } from "next/navigation";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { BilingualLockup } from "../../components/bilingual-lockup";
import { PublicOnly } from "../../components/site-header";
import { LocaleSuggest } from "../../components/locale-suggest";
import { LocaleSwitcher } from "../../components/locale-switcher";
import { PublicFooter } from "../../components/public-footer";
import { PublicHeader } from "../../components/public-header";
import { ThemeToggle } from "../../components/theme-toggle";
import { parseTheme, THEME_COOKIE, THEME_INIT_SCRIPT } from "../../lib/theme";
import { resolveLocale } from "../../lib/locale";
import { publicSignupOpen } from "../../lib/legal";
import { marketingSignupHref } from "../../lib/marketing";
import { publicNav } from "../../lib/public-nav";
import "../../../../packages/ui/dist-css/tokens.css";
import "../../../../packages/ui/styles/base.css";
import "../tailwind.css";

const plex = localFont({
  src: [
    { path: "../fonts/ibm-plex-sans-arabic-latin-400.woff2", weight: "400", style: "normal" },
    { path: "../fonts/ibm-plex-sans-arabic-arabic-400.woff2", weight: "400", style: "normal" },
  ],
  display: "swap",
  variable: "--font-plex",
  adjustFontFallback: false,
});

// v4 "Prism Motion" fonts (OFL-1.1). Loaded as CSS variables only; nothing uses them until each
// screen is migrated, so current pages look the same. Do not preload unused faces.
const jakarta = localFont({
  src: [{ path: "../fonts/plus-jakarta-sans-latin-wght-normal.woff2", weight: "200 800" }],
  display: "swap",
  preload: false,
  variable: "--font-jakarta",
  adjustFontFallback: false,
});
const readex = localFont({
  src: [{ path: "../fonts/readex-pro-arabic-wght-normal.woff2", weight: "160 700" }],
  display: "swap",
  preload: false,
  variable: "--font-readex",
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
  // Opt every page into per-request rendering. The script nonce in the CSP changes on each
  // request, so a prerendered page would carry no nonce and its scripts would be blocked.
  await connection();
  const { locale } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) {
    notFound();
  }
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const themeLabels = {
    label: translate(resolved.lang, "settings.appearance.theme"),
    system: translate(resolved.lang, "settings.theme.system"),
    light: translate(resolved.lang, "settings.theme.light"),
    dark: translate(resolved.lang, "settings.theme.dark"),
  };
  const switcher = (
    <LocaleSwitcher
      locale={resolved.lang}
      label={translate(resolved.lang, "i18n.switcher.label")}
      buttonClassName="h-9 rounded-prism-button border border-prism-border bg-prism-bg px-4 font-[inherit] text-sm font-medium text-prism-fg transition duration-200 ease-prism hover:bg-prism-track motion-reduce:transition-none"
    />
  );
  return (
    <html
      lang={resolved.lang}
      dir={resolved.dir}
      data-theme={theme === "system" ? undefined : theme}
      suppressHydrationWarning
      className={`${plex.variable} ${jakarta.variable} ${readex.variable}`}
    >
      <body className="bg-prism-page">
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <PublicOnly>
          <a
            className="skip sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-30 focus:rounded-prism-input focus:bg-prism-accent focus:px-3 focus:py-2 focus:text-prism-on-accent"
            href="#main"
          >
            {translate(resolved.lang, "nav.skipToContent")}
          </a>
          <PublicHeader
            homeHref={`/${resolved.lang}`}
            homeLabel={translate(resolved.lang, "marketing.site.home")}
            navLabel={translate(resolved.lang, "marketing.site.nav.label")}
            openLabel={translate(resolved.lang, "marketing.site.menu.open")}
            closeLabel={translate(resolved.lang, "marketing.site.menu.close")}
            links={publicNav(resolved.lang).map((item) => ({
              key: item.key,
              href: item.href,
              label: translate(resolved.lang, `marketing.site.nav.${item.key}`),
            }))}
            startFree={{
              href: marketingSignupHref(resolved.lang, publicSignupOpen()),
              label: translate(resolved.lang, "marketing.cta.startFree"),
            }}
            liveDemo={{
              href: `/${resolved.lang}/sample-report`,
              label: translate(resolved.lang, "marketing.cta.liveDemo"),
            }}
            logo={<BilingualLockup />}
            controls={
              <>
                <ThemeToggle labels={themeLabels} initial={theme} />
                {switcher}
              </>
            }
          />
        </PublicOnly>
        <LocaleSuggest
          locale={resolved.lang}
          titleTemplate={translateRaw(resolved.lang, "i18n.suggest.title")}
          switchLabel={translate(resolved.lang, "i18n.suggest.switch")}
          stayTemplate={translateRaw(resolved.lang, "i18n.suggest.dismiss")}
        />
        {children}
        <PublicOnly>
          <PublicFooter
            lang={resolved.lang}
            logo={<BilingualLockup />}
            controls={
              <>
                <ThemeToggle labels={themeLabels} initial={theme} />
                {switcher}
              </>
            }
          />
        </PublicOnly>
      </body>
    </html>
  );
}
