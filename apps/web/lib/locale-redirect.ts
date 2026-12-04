import { negotiateLocale } from "@seo-geo/i18n/negotiate";

export interface LocaleRedirectInput {
  pathname: string;
  cookie?: string | null;
  acceptLanguage?: string | null;
  /** Language hint (`ar` or `en`) only. Country codes are ignored. The country map is TO VERIFY. */
  geo?: string | null;
  userAgent?: string | null;
}

export interface LocaleRedirect {
  status: 302;
  pathname: string;
  vary: "Accept-Language, Cookie";
}

const BOT = /googlebot|bingbot|duckduckbot|baiduspider|yandexbot|slurp/i;

/**
 * Root and unprefixed paths redirect. An explicit `/ar` or `/en` prefix never redirects.
 * Known crawlers are not redirected from Accept-Language or geo.
 */
export function localeRedirect(input: LocaleRedirectInput): LocaleRedirect | null {
  const first = input.pathname.split("/").find((part) => part.length > 0);
  if (first === "ar" || first === "en" || first === "api") return null;
  if (BOT.test(input.userAgent ?? "")) return null;
  const locale = negotiateLocale({
    ...(input.cookie !== undefined ? { cookie: input.cookie } : {}),
    ...(input.acceptLanguage !== undefined ? { acceptLanguage: input.acceptLanguage } : {}),
    ...(input.geo !== undefined ? { geo: input.geo } : {}),
  });
  const suffix = input.pathname === "/" ? "" : input.pathname;
  return {
    status: 302,
    pathname: `/${locale}${suffix}`,
    vary: "Accept-Language, Cookie",
  };
}
