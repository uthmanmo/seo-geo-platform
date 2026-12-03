import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderTokensCss } from "./build.js";

const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "dist-css");
mkdirSync(outDir, { recursive: true });
const file = join(outDir, "tokens.css");
writeFileSync(file, renderTokensCss(), "utf8");
process.stdout.write(`${file}\n`);
