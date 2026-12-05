import { createTranslator } from "next-intl";
import { flattenMessages, loadMessages, type Locale } from "./messages";

const cache = new Map<Locale, (key: string) => string>();

export function translate(locale: Locale, key: string): string {
  let read = cache.get(locale);
  if (read === undefined) {
    // next-intl's translator generic collapses when messages are loaded at runtime.
    const translator: unknown = createTranslator({
      locale,
      // reason: messages are loaded from JSON at runtime, so the catalog generic is not known here.
      messages: loadMessages(locale) as never,
    });
    // reason: createTranslator's return type depends on that generic.
    const call = translator as (messageKey: string) => string;
    read = (messageKey: string) => call(messageKey);
    cache.set(locale, read);
  }
  return read(key);
}

const rawCache = new Map<Locale, Map<string, string | null>>();

/**
 * The message text exactly as written, with placeholders like {language} left in place. For
 * templates the client fills in later. `translate` would throw a formatting error for them.
 * Throws if the key is missing or empty, so a typo is not silent.
 */
export function translateRaw(locale: Locale, key: string): string {
  let flat = rawCache.get(locale);
  if (flat === undefined) {
    flat = flattenMessages(locale);
    rawCache.set(locale, flat);
  }
  const value = flat.get(key);
  if (typeof value !== "string") throw new Error(`i18n: no text for key ${key} in ${locale}`);
  return value;
}
