export type AppLocale = "ar" | "en";

const LOCALES = new Set<string>(["ar", "en"]);

/** Keep the path, query, and hash. Replace only the locale prefix. */
export function switchedHref(
  pathname: string,
  search: string,
  hash: string,
  next: AppLocale,
): string {
  const parts = pathname.split("/");
  if (LOCALES.has(parts[1] ?? "")) parts[1] = next;
  else parts.splice(1, 0, next);
  const path = parts.join("/") || `/${next}`;
  return `${path}${search}${hash}`;
}

export function nativeLanguageName(locale: AppLocale): string {
  return new Intl.DisplayNames([locale], { type: "language" }).of(locale) ?? locale;
}

export function localeChangeBody(
  signedIn: boolean,
  locale: AppLocale,
): { locale: AppLocale } | null {
  if (!signedIn) return null;
  return { locale };
}

export function localeCookie(locale: AppLocale, secure: boolean): string {
  const suffix = secure ? "; Secure" : "";
  return `NEXT_LOCALE=${locale}; Path=/; Max-Age=31536000; SameSite=Lax${suffix}`;
}
