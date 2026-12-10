import type { AppLocale } from "./locale";

export interface PublicNavItem {
  /** Message key under site.nav. */
  readonly key: "freeTools" | "mcp" | "pricing";
  readonly href: string;
}

/**
 * The public header links. Only pages that exist are listed: Features and Free tools join the list
 * when their sections and pages ship (v3 slices 3 and 7), so the header never has a dead link.
 */
export function publicNav(lang: AppLocale): readonly PublicNavItem[] {
  return [
    { key: "freeTools", href: `/${lang}/free-audit` },
    { key: "mcp", href: `/${lang}/mcp` },
    { key: "pricing", href: `/${lang}/pricing` },
  ];
}

export interface FooterColumn {
  readonly key: "product" | "legal";
  readonly links: readonly { readonly key: string; readonly href: string }[];
}

export function footerColumns(lang: AppLocale): readonly FooterColumn[] {
  return [
    {
      key: "product",
      links: [
        { key: "freeTools", href: `/${lang}/free-audit` },
        { key: "pricing", href: `/${lang}/pricing` },
        { key: "mcp", href: `/${lang}/mcp` },
        { key: "sampleReport", href: `/${lang}/sample-report` },
      ],
    },
    {
      key: "legal",
      links: [
        { key: "terms", href: `/${lang}/terms` },
        { key: "privacy", href: `/${lang}/privacy` },
        { key: "contact", href: `/${lang}/contact` },
        { key: "crawler", href: `/${lang}/crawler` },
      ],
    },
  ];
}
