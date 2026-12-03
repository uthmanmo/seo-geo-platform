import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function read(name) {
  return readFileSync(join(root, "apps/web/.next/server/app", `${name}.html`), "utf8");
}

const ar = read("ar");
const en = read("en");
if (!ar.includes('lang="ar"') || !ar.includes('dir="rtl"')) {
  process.stderr.write("check-locale-html: /ar is missing lang=ar dir=rtl\n");
  process.exit(1);
}
if (!en.includes('lang="en"') || !en.includes('dir="ltr"')) {
  process.stderr.write("check-locale-html: /en is missing lang=en dir=ltr\n");
  process.exit(1);
}
process.stdout.write("check-locale-html: /ar rtl and /en ltr\n");
