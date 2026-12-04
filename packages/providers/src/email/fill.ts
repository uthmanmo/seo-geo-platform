import { EmailTemplateError } from "./types.ts";

/** Replaces `{name}` placeholders. Does not interpret ICU plurals. */
export function fill(template: string, vars: Readonly<Record<string, string>>): string {
  return template.replace(/\{([A-Za-z][A-Za-z0-9]*)\}/g, (_match, key: string) => {
    if (!Object.prototype.hasOwnProperty.call(vars, key)) {
      throw new EmailTemplateError(`missing placeholder ${key}`);
    }
    const value = vars[key];
    if (value === undefined) {
      throw new EmailTemplateError(`missing placeholder ${key}`);
    }
    return value;
  });
}

export function placeholderNames(template: string): string[] {
  return [...template.matchAll(/\{([A-Za-z][A-Za-z0-9]*)/g)]
    .map((match) => match[1])
    .filter((name): name is string => name !== undefined)
    .sort();
}

/** Collapses whitespace so a user message cannot spoof extra blocks. Rejects over-long text. */
export function boundedPlainText(raw: string, max: number): string {
  const collapsed = raw.replace(/\s+/g, " ").trim();
  if (collapsed.length > max) {
    throw new EmailTemplateError(`text exceeds ${String(max)} characters`);
  }
  return collapsed;
}
