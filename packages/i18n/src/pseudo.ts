/** en-XA lengthens Latin text. ar-XB marks the string as RTL without changing the words. */
export function pseudoLocalize(kind: "en-XA" | "ar-XB", text: string): string {
  if (kind === "ar-XB") return `\u061C${text}`;
  const expanded = text.replace(/[aeiouAEIOU]/g, (letter) => letter + letter);
  return `[${expanded}]`;
}
