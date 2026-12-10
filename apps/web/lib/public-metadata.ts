import type { Metadata } from "next";
import { translate } from "@seo-geo/i18n";
import { appOrigin } from "./site-origin";
import type { AppLocale } from "./locale";

/** Public pages that have a title and description in the `meta` catalog. */
export type PublicPage = "home" | "freeTrial" | "mcp" | "pricing" | "freeAudit";

const PATH: Record<PublicPage, string> = {
  home: "",
  freeTrial: "/free-trial",
  mcp: "/mcp",
  pricing: "/pricing",
  freeAudit: "/free-audit",
};
const LANGS = ["ar", "en"] as const;
/** The page served when no language is chosen (see negotiateLocale). */
const DEFAULT_LANG: AppLocale = "en";

/** Absolute URL of a public page in one language. The origin comes from APP_URL. */
export function publicUrl(lang: AppLocale, page: PublicPage): string {
  return `${appOrigin()}/${lang}${PATH[page]}`;
}

/** Title, description, canonical, hreflang, Open Graph and Twitter card for one public page. */
export function publicMetadata(lang: AppLocale, page: PublicPage): Metadata {
  const title = translate(lang, `meta.${page}.title`);
  const description = translate(lang, `meta.${page}.description`);
  const url = publicUrl(lang, page);
  return {
    title,
    description,
    alternates: {
      canonical: url,
      languages: {
        ...Object.fromEntries(LANGS.map((l) => [l, publicUrl(l, page)])),
        "x-default": publicUrl(DEFAULT_LANG, page),
      },
    },
    openGraph: {
      type: "website",
      url,
      title,
      description,
      siteName: translate(lang, "meta.brand"),
    },
    twitter: { card: "summary", title, description },
  };
}

/** Pages behind sign-in, and the auth screens: never indexed. */
export const NOINDEX: Metadata = { robots: { index: false, follow: false } };

/** Organization and WebSite JSON-LD for the home page. Only the name and URL, both visible on the page. */
export function homeJsonLd(lang: AppLocale): string {
  const name = translate(lang, "meta.brand");
  const url = appOrigin();
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", name, url },
      { "@type": "WebSite", name, url, inLanguage: lang },
    ],
  };
  // `<` is escaped so the text can never close the script element.
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
