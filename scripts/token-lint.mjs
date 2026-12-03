// Fails when apps or UI components use a raw hex color or a raw z-index.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const HEX = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})\b/;
const Z_INDEX = /(?:z-index\s*:\s*|zIndex\s*:\s*|zIndex=\{\s*)\d/;

export function violationsInText(filename, text) {
  const found = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.includes("token-lint:allow")) continue;
    if (HEX.test(line) || Z_INDEX.test(line)) {
      found.push(`${filename}:${String(i + 1)}`);
    }
  }
  return found;
}

function walk(dir, out) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const entry of entries) {
    const path = join(dir, entry);
    const info = statSync(path);
    if (info.isDirectory()) {
      if (
        entry === "node_modules" ||
        entry === "dist-css" ||
        entry === "tokens" ||
        entry === ".next"
      ) {
        continue;
      }
      walk(path, out);
    } else if (/\.(tsx|ts|css|jsx|js)$/.test(entry)) {
      out.push(...violationsInText(path, readFileSync(path, "utf8")));
    }
  }
}

const roots = process.argv.slice(2);
const targets = roots.length > 0 ? roots : ["apps", "packages/ui/components"];
const violations = [];
for (const root of targets) walk(root, violations);
if (violations.length > 0) {
  process.stderr.write("token-lint: raw hex or z-index\n");
  for (const item of violations) process.stderr.write(`  ${item}\n`);
  process.exit(1);
}
process.stdout.write("token-lint: no raw hex or z-index\n");
