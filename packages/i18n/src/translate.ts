import { createTranslator } from "next-intl";
import { loadMessages, type Locale } from "./messages";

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
