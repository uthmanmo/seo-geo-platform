import type { ReactNode } from "react";
import { translate, type Locale } from "@seo-geo/i18n";
import { visibleNav, type NavItem } from "@seo-geo/core/flags";
import { AppFrame } from "../../../../../packages/ui/patterns/app-frame";
import { CommandPaletteHost } from "../../../components/command-palette-host";
import { LocaleSwitcher } from "../../../components/locale-switcher";
import { resolveLocale } from "../../../lib/locale";
import { notFound } from "next/navigation";

const NAV: NavItem[] = [
  { href: "/today" },
  { href: "/sites" },
  { href: "/geo", flag: "geo" },
  { href: "/reports", flag: "reports" },
];

const LABEL_KEY = {
  "/today": "nav.today",
  "/sites": "nav.sites",
  "/geo": "nav.geo",
  "/reports": "nav.reports",
} as const;

export default async function AppLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}): Promise<ReactNode> {
  const { locale } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  const lang = resolved.lang;
  const items = visibleNav(NAV).map((item) => ({
    href: `/${lang}${item.href}`,
    label: translate(lang, LABEL_KEY[item.href as keyof typeof LABEL_KEY]),
  }));
  return (
    <>
      <CommandPaletteHost
        granted={["sites.write"]}
        labels={{
          placeholder: translate(lang, "command.placeholder"),
          empty: translate(lang, "command.noResults"),
          shortcutsTitle: translate(lang, "nav.commandPalette"),
          open: translate(lang, "nav.commandPalette"),
        }}
      />
      <AppFrame
        items={items}
        labels={{
          skip: translate(lang, "nav.skipToContent"),
          collapse: translate(lang, "nav.collapseSidebar"),
          expand: translate(lang, "nav.expandSidebar"),
        }}
        switcher={<LocaleSwitcher locale={lang} label={translate(lang, "i18n.switcher.label")} />}
      >
        {children}
      </AppFrame>
    </>
  );
}

export type { Locale };
