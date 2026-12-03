// Fails on physical CSS properties and on Arabic letter-spacing / kashida.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const BANNED = [
  /margin-left\s*:/,
  /margin-right\s*:/,
  /padding-left\s*:/,
  /padding-right\s*:/,
  /border-left(?:-width)?\s*:/,
  /border-right(?:-width)?\s*:/,
  /text-align\s*:\s*(?:left|right)\b/,
  /letter-spacing\s*:/,
  /kashida/i,
  /(?:^|[;{}\s])(?:left|right)\s*:/,
];

function walk(dir, out) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry === "node_modules" || entry === ".next" || entry === "fonts") continue;
    const path = join(dir, entry);
    const info = statSync(path);
    if (info.isDirectory()) walk(path, out);
    else if (/\.(css|tsx|ts)$/.test(entry)) out.push(path);
  }
}

const roots = process.argv.slice(2);
const targets =
  roots.length > 0
    ? roots
    : [
        "packages/ui/styles",
        "packages/ui/components",
        "packages/ui/motion",
        "packages/ui/patterns",
        "apps/web",
      ];
const violations = [];
for (const root of targets) {
  const files = [];
  walk(root, files);
  for (const file of files) {
    const lines = readFileSync(file, "utf8").split("\n");
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (line.includes("logical-css:allow")) continue;
      if (/^\s*(\/\/|\/\*|\*)/.test(line)) continue;
      if (BANNED.some((rule) => rule.test(line))) violations.push(`${file}:${String(i + 1)}`);
    }
  }
}
if (violations.length > 0) {
  process.stderr.write("logical-css: physical property, letter-spacing, or kashida\n");
  for (const item of violations) process.stderr.write(`  ${item}\n`);
  process.exit(1);
}
process.stdout.write("logical-css: logical properties only\n");
