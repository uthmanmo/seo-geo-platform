// Starts the built app, fetches /ar and /en, and checks the language and direction of the HTML and
// the security headers. Pages render per request now (the CSP nonce is new each time), so there is
// no prerendered file to read. Runs after `next build` in `pnpm build`.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const port = 3900 + Math.floor(Math.random() * 90);
const base = `http://127.0.0.1:${String(port)}`;

function fail(message) {
  process.stderr.write(`check-locale-html: ${message}\n`);
  child.kill("SIGTERM");
  process.exit(1);
}

// Run Next directly with node (not through npx) so killing the child stops the server itself.
const nextBin = createRequire(join(root, "apps/web/package.json")).resolve("next/dist/bin/next");
const child = spawn(process.execPath, [nextBin, "start", "-p", String(port)], {
  cwd: join(root, "apps/web"),
  env: { ...process.env, NODE_ENV: "production" },
  stdio: "ignore",
});
child.on("error", (error) => {
  process.stderr.write(`check-locale-html: could not start the server: ${error.message}\n`);
  process.exit(1);
});

async function waitUntilUp() {
  for (let i = 0; i < 60; i += 1) {
    try {
      await globalThis.fetch(`${base}/ar`, { redirect: "manual" });
      return;
    } catch {
      await sleep(500);
    }
  }
  fail("the server did not start within 30 seconds");
}

async function page(path) {
  const response = await globalThis.fetch(`${base}${path}`);
  return { html: await response.text(), headers: response.headers, status: response.status };
}

await waitUntilUp();
const ar = await page("/ar");
const en = await page("/en");
if (ar.status !== 200 || !ar.html.includes('lang="ar"') || !ar.html.includes('dir="rtl"')) {
  fail("/ar is missing lang=ar dir=rtl");
}
if (en.status !== 200 || !en.html.includes('lang="en"') || !en.html.includes('dir="ltr"')) {
  fail("/en is missing lang=en dir=ltr");
}

for (const [name, result] of [
  ["/ar", ar],
  ["/en", en],
]) {
  const csp = result.headers.get("content-security-policy") ?? "";
  const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
  if (nonce === undefined) fail(`${name} has no CSP nonce`);
  const script = csp.split("; ").find((d) => d.startsWith("script-src ")) ?? "";
  if (script.includes("unsafe-inline") || script.includes("unsafe-eval")) {
    fail(`${name} script-src allows unsafe code`);
  }
  for (const directive of ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'"]) {
    if (!csp.includes(directive)) fail(`${name} CSP is missing ${directive}`);
  }
  const tags = result.html.match(/<script\b[^>]*>/g) ?? [];
  const bare = tags.filter((tag) => !tag.includes(`nonce="${nonce}"`));
  if (tags.length === 0 || bare.length > 0) {
    fail(`${name}: ${String(bare.length)} of ${String(tags.length)} script tags lack the nonce`);
  }
  for (const header of [
    "strict-transport-security",
    "x-content-type-options",
    "referrer-policy",
    "permissions-policy",
    "x-frame-options",
  ]) {
    if (!result.headers.get(header)) fail(`${name} is missing the ${header} header`);
  }
}
const nonceOf = (r) => /'nonce-([^']+)'/.exec(r.headers.get("content-security-policy") ?? "")?.[1];
if (nonceOf(ar) === nonceOf(en)) fail("two requests got the same nonce");

child.kill("SIGTERM");
process.stdout.write("check-locale-html: /ar rtl and /en ltr, headers and nonces present\n");
process.exit(0);
