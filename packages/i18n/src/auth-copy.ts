import ar from "../messages/ar/auth.json" with { type: "json" };
import en from "../messages/en/auth.json" with { type: "json" };

export type AuthLocale = "ar" | "en";

export function authCopy(locale: AuthLocale): typeof en {
  return locale === "ar" ? ar : en;
}
