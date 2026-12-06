import { LOCALES, type Locale } from "./locales";

export interface NegotiateInput {
  /** Signed-in saved preference (`user.locale`). */
  user?: string | null;
  /** Anonymous saved preference (`NEXT_LOCALE` cookie). */
  cookie?: string | null;
  /** Explicit URL prefix. A saved preference wins; the page itself is not redirected. */
  url?: string | null;
  acceptLanguage?: string | null;
  /**
   * Language hint derived from a geo header. Used only when supported
   * Accept-Language tags share the top quality value. It never forces a language.
   */
  geo?: string | null;
}

function supported(value: string | null | undefined): Locale | null {
  if (value === "ar" || value === "en") return value;
  return null;
}

interface RankedTag {
  tag: string;
  q: number;
}

/** Primary language tags in header order. Quality values are kept for negotiation. */
export function languageTag(header: string): string[] {
  return rankedAcceptLanguage(header).map((item) => item.tag);
}

function rankedAcceptLanguage(header: string): RankedTag[] {
  const ranked: RankedTag[] = [];
  for (const part of header.split(",")) {
    const pieces = part.split(";").map((piece) => piece.trim());
    const raw = pieces[0]?.toLowerCase() ?? "";
    if (raw.length === 0) continue;
    const tag = raw.split("-")[0] ?? raw;
    if (tag.length === 0) continue;
    let q = 1;
    for (const piece of pieces.slice(1)) {
      const match = /^q=(0(?:\.\d+)?|1(?:\.0+)?)$/i.exec(piece);
      if (match?.[1] !== undefined) q = Number(match[1]);
    }
    ranked.push({ tag, q });
  }
  return ranked;
}

/** Default site language: English. Arabic is a full second locale (RTL). */
export const DEFAULT_LOCALE: Locale = "en";

const LATIN_ONLY = new Set(["en", "fr", "es", "de", "pt", "tr", "id", "nl", "it", "pl", "sv"]);

/**
 * Addendum order (Othman, 2026-12-03; GLB §9.2): saved preference
 * (user, then cookie), then URL, then Accept-Language, then geo as a tie-break only.
 * An explicit URL still renders. A different saved preference is a suggestion, not a redirect.
 * Latin-only Accept-Language with no ar/en falls back to en. Anything else (empty input, or only languages we do not serve) falls back to the default locale, English (owner decision 2026-12-06, 15:19; before that it was ar).
 */
export function negotiateLocale(input: NegotiateInput): Locale {
  for (const candidate of [input.user, input.cookie, input.url]) {
    const locale = supported(candidate);
    if (locale !== null) return locale;
  }
  const ranked = rankedAcceptLanguage(input.acceptLanguage ?? "");
  const supportedRanks = ranked.filter((item) => (LOCALES as readonly string[]).includes(item.tag));
  if (supportedRanks.length > 0) {
    const top = Math.max(...supportedRanks.map((item) => item.q));
    const tied: Locale[] = [];
    for (const item of supportedRanks) {
      if (item.q !== top) continue;
      const locale = supported(item.tag);
      if (locale !== null && !tied.includes(locale)) tied.push(locale);
    }
    const geo = supported(input.geo);
    if (tied.length > 1 && geo !== null && tied.includes(geo)) return geo;
    return tied[0] ?? DEFAULT_LOCALE;
  }
  if (ranked.length > 0 && ranked.every((item) => LATIN_ONLY.has(item.tag))) return "en";
  return DEFAULT_LOCALE;
}
