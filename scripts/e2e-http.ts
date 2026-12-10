// No-browser end-to-end check over real HTTP. Starts a throwaway PostgreSQL (or the CI container
// when CI_DATABASE_URL is set), applies the migrations, starts the BUILT web app against it and
// walks the sign-up, verify, sign-in, session and sign-out flow with fetch, plus headers and
// locale. Run after `pnpm build`:  pnpm e2e:http
// Not covered (server actions need a browser): workspace creation, settings, members, language
// switch by click. Those stay as open items in docs/STATE.md.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { createMigratedDatabase, startTestCluster } from "../packages/db/src/test-db.ts";
import { makeScratchRun } from "./rasad-scratch.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const runDir = await makeScratchRun("e2e-http");
const webDir = join(root, "apps/web");
const mailDir = join(runDir, "mail");
const port = 3900 + Math.floor(Math.random() * 90);
const base = `http://127.0.0.1:${String(port)}`;
const results: string[] = [];

function check(name: string, ok: boolean, detail = ""): void {
  results.push(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
  if (!ok) throw new Error(`${name} ${detail}`);
}

const cluster = await startTestCluster();
const db = await createMigratedDatabase(cluster);
const url = (c: {
  user?: string | undefined;
  password?: string | (() => string | Promise<string>) | undefined;
  host?: string | undefined;
  port?: number | undefined;
  database?: string | undefined;
}): string =>
  `postgres://${encodeURIComponent(c.user ?? "")}:${encodeURIComponent(typeof c.password === "string" ? c.password : "")}@${c.host ?? "127.0.0.1"}:${String(c.port)}/${c.database ?? ""}`;

const nextBin = createRequire(join(webDir, "package.json")).resolve("next/dist/bin/next");
const server = spawn(process.execPath, [nextBin, "start", "-p", String(port)], {
  cwd: webDir,
  // NODE_ENV=test: the env schema refuses the file email provider in production, and no real
  // provider exists yet. The cookie is non-secure because APP_URL is http on loopback.
  env: {
    PATH: process.env.PATH,
    NODE_ENV: "test",
    TMPDIR: runDir,
    RASAD_TEST_MAIL_DIR: join(runDir, "mail"),
    DATABASE_URL: url(db.user),
    DATABASE_URL_DIRECT: url(db.owner),
    APP_URL: base,
    AUTH_SECRET: randomBytes(24).toString("hex"),
    ENCRYPTION_KEY_CURRENT: randomBytes(32).toString("base64"),
    EMAIL_FROM: "noreply@example.test",
    LOG_LEVEL: "silent",
  },
  stdio: "ignore",
});

let failed: unknown;
try {
  for (let i = 0; ; i += 1) {
    try {
      await fetch(`${base}/api/healthz`);
      break;
    } catch {
      if (i > 80) throw new Error("server did not start within 40 seconds");
      await sleep(500);
    }
  }
  const post = (
    path: string,
    body: unknown,
    headers: Record<string, string> = {},
  ): Promise<Response> =>
    fetch(`${base}${path}`, {
      method: "POST",
      redirect: "manual",
      headers: { "content-type": "application/json", origin: base, ...headers },
      body: JSON.stringify(body),
    });
  const get = (path: string, cookie?: string): Promise<Response> =>
    fetch(`${base}${path}`, { redirect: "manual", headers: cookie ? { cookie } : {} });

  const email = `e2e-${randomBytes(4).toString("hex")}@example.test`;
  const password = `e2e-${randomBytes(9).toString("hex")}`;

  check("healthz 200", (await get("/api/healthz")).status === 200);
  const ready = await get("/api/readyz");
  check("readyz 200 against the migrated database", ready.status === 200, String(ready.status));

  for (const [lang, dir] of [
    ["ar", "rtl"],
    ["en", "ltr"],
  ] as const) {
    const page = await get(`/${lang}/login`);
    const html = await page.text();
    check(
      `/${lang}/login ${dir}`,
      page.status === 200 && html.includes(`lang="${lang}"`) && html.includes(`dir="${dir}"`),
    );
    const csp = page.headers.get("content-security-policy") ?? "";
    check(
      `/${lang}/login CSP nonce, no unsafe script`,
      csp.includes("'nonce-") && !/script-src[^;]*unsafe/.test(csp),
    );
    check(
      `/${lang}/login frame and sniff headers`,
      page.headers.get("x-content-type-options") === "nosniff" &&
        !!page.headers.get("x-frame-options"),
    );
  }

  const anon = await get("/en/today");
  check(
    "signed-out /en/today goes to login",
    anon.status >= 300 &&
      anon.status < 400 &&
      (anon.headers.get("location") ?? "").endsWith("/en/login"),
    `${String(anon.status)} ${anon.headers.get("location") ?? ""}`,
  );

  const signupBody = { name: "E2E User", email, password, acceptTerms: true, locale: "en" };
  check(
    "signup without Origin is refused",
    (
      await fetch(`${base}/api/auth/signup`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(signupBody),
      })
    ).status === 403,
  );
  check(
    "signup with a foreign Origin is refused",
    (await post("/api/auth/signup", signupBody, { origin: "https://evil.example" })).status === 403,
  );
  check(
    "signup with a form content type is refused",
    (await post("/api/auth/signup", signupBody, { "content-type": "text/plain" })).status === 415,
  );
  check(
    "signup with a short password is refused",
    (await post("/api/auth/signup", { ...signupBody, password: "short" })).status === 400,
  );
  check("signup 202", (await post("/api/auth/signup", signupBody)).status === 202);

  const early = await post("/api/auth/login", { email, password });
  const earlyCookie = (early.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
  check(
    "login before verify says verify",
    early.status === 200 && ((await early.json()) as { next: string }).next === "verify",
  );
  const unverified = await get("/en/today", earlyCookie);
  check(
    "unverified session /en/today goes to verify",
    (unverified.headers.get("location") ?? "").endsWith("/en/verify"),
    unverified.headers.get("location") ?? String(unverified.status),
  );

  let token: string | undefined;
  for (let i = 0; i < 20 && token === undefined; i += 1) {
    for (const file of await readdir(mailDir).catch(() => [] as string[])) {
      const text = await readFile(join(mailDir, file), "utf8");
      if (text.includes(email)) token = /\/verify\/([A-Za-z0-9_-]+)/.exec(text)?.[1];
    }
    if (token === undefined) await sleep(250);
  }
  check("verification mail written with a token", token !== undefined);
  check(
    "wrong verification token is refused",
    (await post("/api/auth/verify-email", { token: "x".repeat(43) })).status === 400,
  );
  check("verify email 200", (await post("/api/auth/verify-email", { token })).status === 200);
  check(
    "verify token is single use",
    (await post("/api/auth/verify-email", { token })).status === 400,
  );

  check(
    "wrong password 401",
    (await post("/api/auth/login", { email, password: `${password}x` })).status === 401,
  );
  const login = await post("/api/auth/login", { email, password });
  const setCookie = login.headers.get("set-cookie") ?? "";
  const cookie = setCookie.split(";")[0] ?? "";
  check(
    "login 200 to app with HttpOnly SameSite cookie",
    login.status === 200 &&
      ((await login.json()) as { next: string }).next === "app" &&
      /HttpOnly/i.test(setCookie) &&
      /SameSite=Lax/i.test(setCookie),
  );

  const inside = await get("/en/today", cookie);
  const loc = inside.headers.get("location") ?? "";
  check(
    "verified session reaches the app (no login or verify redirect)",
    !loc.endsWith("/login") && !loc.endsWith("/verify") && inside.status < 500,
    `${String(inside.status)} ${loc}`,
  );

  for (const path of ["/en/admin?staff=1", "/en/admin/jobs?staff=1", "/en/admin/users?staff=1"]) {
    const res = await get(path, cookie);
    check(`signed-in non-staff user gets 404 on ${path}`, res.status === 404, String(res.status));
  }
  const anonAdmin = await get("/en/admin/jobs?staff=1");
  check(
    "signed-out admin request goes to login",
    anonAdmin.status >= 300 && (anonAdmin.headers.get("location") ?? "").endsWith("/en/login"),
    String(anonAdmin.status),
  );

  const out = await post("/api/auth/logout", {}, { cookie });
  check("logout 204", out.status === 204);
  const after = await get("/en/today", cookie);
  check(
    "old cookie no longer works after logout",
    (after.headers.get("location") ?? "").endsWith("/en/login"),
    `${String(after.status)} ${after.headers.get("location") ?? ""}`,
  );
} catch (error) {
  failed = error;
} finally {
  server.kill("SIGTERM");
  await db.drop().catch(() => undefined);
  await cluster.stop().catch(() => undefined);
}
process.stdout.write(`${results.join("\n")}\n`);
if (failed !== undefined) {
  process.stderr.write(
    `e2e-http failed: ${failed instanceof Error ? failed.message : "unknown"}\n`,
  );
  process.exit(1);
}
process.stdout.write(`e2e-http: ${String(results.length)} checks passed\n`);
process.exit(0);
