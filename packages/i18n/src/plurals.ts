export type ArabicPlural = "zero" | "one" | "two" | "few" | "many" | "other";

/** CLDR Arabic plural categories. 100 is `other` (n % 100 === 0 and n !== 0). */
export function arabicPluralCategory(value: number): ArabicPlural {
  const n = Math.abs(value);
  if (n === 0) return "zero";
  if (n === 1) return "one";
  if (n === 2) return "two";
  const mod = n % 100;
  if (mod >= 3 && mod <= 10) return "few";
  if (mod >= 11 && mod <= 99) return "many";
  return "other";
}

export function englishPluralCategory(value: number): "one" | "other" {
  return Math.abs(value) === 1 ? "one" : "other";
}

/**
 * Renders one `{name, plural, cat {text}}` message.
 * `#` becomes the count. This is the subset the P0 catalog uses.
 */
export function formatPlural(template: string, count: number, locale: "ar" | "en"): string {
  const category = locale === "ar" ? arabicPluralCategory(count) : englishPluralCategory(count);
  const match = /\{\s*\w+\s*,\s*plural\s*,([\s\S]*)\}\s*$/.exec(template);
  if (match?.[1] === undefined) {
    throw new Error("plural template is not ICU plural syntax");
  }
  const body = match[1];
  const forms = new Map<string, string>();
  const form = /(\w+)\s*\{([^{}]*)\}/g;
  for (const found of body.matchAll(form)) {
    const name = found[1];
    const text = found[2];
    if (name !== undefined && text !== undefined) forms.set(name, text);
  }
  const chosen = forms.get(category) ?? forms.get("other");
  if (chosen === undefined) throw new Error(`plural category ${category} is missing`);
  return chosen.replaceAll("#", String(count));
}
