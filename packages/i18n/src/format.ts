export type NumberingSystem = "latn" | "arab";

export function formatNumber(
  value: number,
  locale: "ar" | "en",
  numberingSystem: NumberingSystem,
): string {
  return new Intl.NumberFormat(locale, { numberingSystem }).format(value);
}
