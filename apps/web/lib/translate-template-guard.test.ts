import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { flattenMessages, placeholderNames } from "@seo-geo/i18n";
import { describe, expect, it } from "vitest";

const repo = join(dirname(fileURLToPath(import.meta.url)), "../../..");

function sources(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === "dist") continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...sources(path));
      continue;
    }
    if (!/\.(ts|tsx)$/.test(entry.name) || /\.test\.(ts|tsx)$/.test(entry.name)) continue;
    out.push(path);
  }
  return out;
}

describe("translate() and message templates", () => {
  it("never hands a message that still holds a placeholder to the formatter", () => {
    // A message with {name} is a template the caller fills in, so it goes through translateRaw.
    // This covers literal keys only; a key built at runtime is not resolved here.
    const catalog = flattenMessages("en");
    const offenders: string[] = [];
    for (const file of [...sources(join(repo, "apps/web")), ...sources(join(repo, "packages"))]) {
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(/\btranslate\(\s*[^,()]*,\s*"([^"]+)"/g)) {
        const key = match[1];
        const text = key === undefined ? undefined : catalog.get(key);
        if (typeof text !== "string") continue;
        const names = placeholderNames(text);
        if (names.length === 0) continue;
        offenders.push(`${relative(repo, file)}: ${key ?? ""} has ${names.join(",")}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
