export type AppLocale = "ar" | "en";

export function resolveLocale(value: string): { lang: AppLocale; dir: "rtl" | "ltr" } | null {
  if (value === "ar") return { lang: "ar", dir: "rtl" };
  if (value === "en") return { lang: "en", dir: "ltr" };
  return null;
}
