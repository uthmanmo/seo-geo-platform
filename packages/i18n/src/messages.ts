import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const LOCALES = ["ar", "en"] as const;
export type Locale = (typeof LOCALES)[number];

/** Seed Arabic. Native-speaker review is required before the copy is final. This does not block P0. */
export const ARABIC_NEEDS_NATIVE_REVIEW = true;

const root = join(dirname(fileURLToPath(import.meta.url)), "../messages");

export type MessageTree = Record<string, unknown>;

export function loadMessages(locale: string): MessageTree {
  const dir = join(root, locale);
  const messages: MessageTree = {};
  for (const file of readdirSync(dir)) {
    if (!file.endsWith(".json")) continue;
    const parsed: unknown = JSON.parse(readFileSync(join(dir, file), "utf8"));
    messages[file.slice(0, -5)] = parsed;
  }
  return messages;
}

function walk(value: unknown, path: string, out: Map<string, string | null>): void {
  if (typeof value === "string" || value === null) {
    out.set(path, value);
    return;
  }
  if (typeof value === "object" && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value)) {
      walk(child, path === "" ? key : `${path}.${key}`, out);
    }
  }
}

export function flattenMessages(locale: string): Map<string, string | null> {
  const out = new Map<string, string | null>();
  walk(loadMessages(locale), "", out);
  return out;
}

export function placeholderNames(template: string): string[] {
  // `{name}` or `{name, plural...}`. Plural branches are `{text}` and are not names.
  return [...template.matchAll(/\{([A-Za-z][A-Za-z0-9]*)\s*[,}]/g)]
    .map((match) => match[1])
    .filter((name): name is string => name !== undefined)
    .sort();
}

export function catalogProblems(left: string, right: string): string[] {
  const a = flattenMessages(left);
  const b = flattenMessages(right);
  const problems: string[] = [];
  const keys = new Set([...a.keys(), ...b.keys()]);
  for (const key of [...keys].sort()) {
    if (!a.has(key) || !b.has(key)) {
      problems.push(`missing ${key}`);
      continue;
    }
    const av = a.get(key);
    const bv = b.get(key);
    if (av === null || bv === null) continue;
    if (av === undefined || bv === undefined) {
      problems.push(`missing ${key}`);
      continue;
    }
    if (placeholderNames(av).join(",") !== placeholderNames(bv).join(",")) {
      problems.push(`placeholders ${key}`);
    }
  }
  return problems;
}
