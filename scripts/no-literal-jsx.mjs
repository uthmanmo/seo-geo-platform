// Flags JSX text that contains letters. Brand lockups mark the line with jsx-literal:allow.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const TEXT = />\s*([^<{]*[A-Za-z\u0600-\u06FF][^<{]*)\s*</;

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
    if (statSync(path).isDirectory()) walk(path, out);
    else if (entry.endsWith(".tsx")) out.push(path);
  }
}

const roots = process.argv.slice(2);
const targets = roots.length > 0 ? roots : ["apps/web"];
const violations = [];
for (const root of targets) {
  const files = [];
  walk(root, files);
  for (const file of files) {
    const lines = readFileSync(file, "utf8").split("\n");
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (line.includes("jsx-literal:allow")) continue;
      if (TEXT.test(line)) violations.push(`${file}:${String(i + 1)}`);
    }
  }
}
if (violations.length > 0) {
  process.stderr.write("no-literal-jsx: hardcoded JSX text\n");
  for (const item of violations) process.stderr.write(`  ${item}\n`);
  process.exit(1);
}
process.stdout.write("no-literal-jsx: catalog text only\n");
