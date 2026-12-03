import { LOCALES, type Locale } from "./messages";

export interface NegotiateInput {
  user?: string | null;
  url?: string | null;
  cookie?: string | null;
  acceptLanguage?: string | null;
}

function supported(value: string | null | undefined): Locale | null {
  if (value === "ar" || value === "en") return value;
  return null;
}

/** Primary language tag, lowercased, without region. */
export function languageTag(header: string): string[] {
  return header
    .split(",")
    .map((part) => part.split(";")[0]?.trim().toLowerCase() ?? "")
    .filter((part) => part.length > 0)
    .map((part) => part.split("-")[0] ?? part);
}

const LATIN_ONLY = new Set(["en", "fr", "es", "de", "pt", "tr", "id", "nl", "it", "pl", "sv"]);

/**
 * Task acceptance order: user, then URL, then cookie, then Accept-Language.
 * The addendum lists cookie before the URL. This function follows the task test.
 * An Accept-Language list with no ar/en falls back to en when every tag is Latin, otherwise ar.
 */
export function negotiateLocale(input: NegotiateInput): Locale {
  for (const candidate of [input.user, input.url, input.cookie]) {
    const locale = supported(candidate);
    if (locale !== null) return locale;
  }
  const tags = languageTag(input.acceptLanguage ?? "");
  for (const tag of tags) {
    if ((LOCALES as readonly string[]).includes(tag)) return tag as Locale;
  }
  if (tags.length > 0 && tags.every((tag) => LATIN_ONLY.has(tag))) return "en";
  return "ar";
}
