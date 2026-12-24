import type { Metadata } from "next";
import type { ReactNode } from "react";
import { translate, translateRaw, type Locale } from "@seo-geo/i18n";
import { visibleNav, type NavItem } from "@seo-geo/core/flags";
import { AppFrame } from "../../../../../packages/ui/patterns/app-frame";
import { CommandPaletteHost } from "../../../components/command-palette-host";
import { TrialBannerHost } from "../../../components/trial-banner-host";
import { LocaleSwitcher } from "../../../components/locale-switcher";
import { ThemeToggle } from "../../../components/theme-toggle";
import { parseTheme, THEME_COOKIE } from "../../../lib/theme";
import { resolveLocale } from "../../../lib/locale";
import { fillTrialDays } from "../../../lib/trial-banner";
import { getTrialState } from "../../../lib/trial-state";
import {
  Coins,
  FileText,
  Globe,
  LayoutDashboard,
  ListChecks,
  Radar,
  ScanSearch,
  Settings,
  Users,
} from "lucide-react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { LogoutButton } from "../../../components/logout-button";
import { NOINDEX } from "../../../lib/public-metadata";
import { getSession, sessionRedirect } from "../../../lib/session";

// Everything behind sign-in stays out of search results.
// Every page needs a title (WCAG 2.4.2): the product name until each screen has its own.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return { ...NOINDEX, title: translate(locale === "en" ? "en" : "ar", "meta.brand") };
}

const NAV: NavItem[] = [
  { href: "/today" },
  { href: "/sites" },
  { href: "/members" },
  { href: "/ai-check" },
  { href: "/ai-prompts" },
  { href: "/credits" },
  { href: "/settings" },
  { href: "/geo", flag: "geo" },
  { href: "/reports", flag: "reports" },
];

const NAV_ICON = {
  "/today": <LayoutDashboard size={18} aria-hidden />,
  "/sites": <Globe size={18} aria-hidden />,
  "/members": <Users size={18} aria-hidden />,
  "/ai-check": <ScanSearch size={18} aria-hidden />,
  "/ai-prompts": <ListChecks size={18} aria-hidden />,
  "/credits": <Coins size={18} aria-hidden />,
  "/settings": <Settings size={18} aria-hidden />,
  "/geo": <Radar size={18} aria-hidden />,
  "/reports": <FileText size={18} aria-hidden />,
} as const;

const LABEL_KEY = {
  "/today": "nav.today",
  "/sites": "nav.sites",
  "/members": "members.title",
  "/ai-check": "nav.geo",
  "/ai-prompts": "aiprompts.nav",
  "/credits": "nav.credits",
  "/settings": "nav.settings",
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
  const target = sessionRedirect(lang, await getSession());
  if (target !== null) redirect(target);
  const trial = await getTrialState();
  const items = visibleNav(NAV).map((item) => ({
    href: `/${lang}${item.href}`,
    label: translate(lang, LABEL_KEY[item.href as keyof typeof LABEL_KEY]),
    icon: NAV_ICON[item.href as keyof typeof NAV_ICON],
  }));
  return (
    <>
      {trial === null ? null : (
        <TrialBannerHost
          daysLabel={fillTrialDays(translate(lang, "trial.banner.daysLeft"), trial.daysLeft, lang)}
          remainingLabel={trial.remainingLabel}
          meterLabel={translate(lang, "trial.meter.label")}
          seePlans={translate(lang, "trial.banner.seePlans")}
          seePlansHref={`/${lang}/free-trial`}
          closeLabel={translate(lang, "common.close")}
        />
      )}
      <AppFrame
        items={items}
        labels={{
          skip: translate(lang, "nav.skipToContent"),
          collapse: translate(lang, "nav.collapseSidebar"),
          expand: translate(lang, "nav.expandSidebar"),
        }}
        switcher={
          <>
            <CommandPaletteHost
              granted={["sites.write"]}
              labels={{
                placeholder: translate(lang, "command.placeholder"),
                // The palette fills {query} on the client, so the template is passed through unformatted.
                empty: translateRaw(lang, "command.noResults"),
                shortcutsTitle: translate(lang, "nav.commandPalette"),
                open: translate(lang, "nav.commandPalette"),
              }}
            />
            <ThemeToggle
              className="ui-button inline-flex items-center justify-center"
              initial={parseTheme((await cookies()).get(THEME_COOKIE)?.value)}
              labels={{
                label: translate(lang, "settings.appearance.theme"),
                system: translate(lang, "settings.theme.system"),
                light: translate(lang, "settings.theme.light"),
                dark: translate(lang, "settings.theme.dark"),
              }}
            />
            <LocaleSwitcher locale={lang} label={translate(lang, "i18n.switcher.label")} />
            <LogoutButton label={translate(lang, "nav.logout")} loginHref={`/${lang}/login`} />
          </>
        }
      >
        {children}
      </AppFrame>
    </>
  );
}

export type { Locale };
