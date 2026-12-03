import ar from "../messages/ar/system.json" with { type: "json" };
import en from "../messages/en/system.json" with { type: "json" };

export type SystemLocale = "ar" | "en";

export function systemCopy(locale: SystemLocale): typeof en {
  return locale === "ar" ? ar : en;
}

export function fillSystem(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/\{([A-Za-z]+)\}/g, (match, key: string) => values[key] ?? match);
}
