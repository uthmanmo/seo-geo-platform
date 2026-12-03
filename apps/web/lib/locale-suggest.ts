export type AppLocale = "ar" | "en";

export function suggestLocale(saved: string | null, current: AppLocale): AppLocale | null {
  if ((saved === "ar" || saved === "en") && saved !== current) return saved;
  return null;
}

export function swapLocale(pathname: string, next: AppLocale): string {
  const parts = pathname.split("/");
  if (parts[1] === "ar" || parts[1] === "en") parts[1] = next;
  else parts.splice(1, 0, next);
  return parts.join("/") || `/${next}`;
}

export function fillName(template: string, name: string): string {
  return template.replaceAll("{language}", name).replaceAll("{current}", name);
}

export function nativeLanguageName(locale: AppLocale): string {
  return new Intl.DisplayNames([locale], { type: "language" }).of(locale) ?? locale;
}
