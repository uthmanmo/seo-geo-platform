// TEST-ONLY, LOCAL-ONLY end-to-end audit proof. Throwaway PostgreSQL, the BUILT web app, a real
// worker process-in-test with the crawl switch turned on ONLY through the test hook (the shipped
// constant stays false), and a fixture site served by an injected fetcher: no network request is
// made. It verifies a pending site through a synthetic TXT, file or meta-tag challenge, presses the real start
// button, runs one real dispatch pass, and asserts the completed results and test credits. Run after the web build, from the repo root:
//   node --import tsx scripts/e2e-audit-proof.ts      Output: /tmp/rasad-scratch/e2e-audit-proof-*/screenshots/<SHOT_PREFIX>-*.png
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { networkInterfaces } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { Ledger } from "../packages/credits/src/index.ts";
import { createBoss, dispatchQueuedRuns, installQueues } from "../packages/jobs/src/index.ts";
import {
  createVerifier,
  describeChallenge,
  FILE_PATH,
  META_NAME,
} from "../packages/core/src/site-verification.ts";
import {
  listQueuedRunsForDispatch,
  recordVerification,
  latestVerification,
} from "../packages/db/src/index.ts";
import { startWorker } from "../apps/worker/src/worker.ts";
import {
  createMigratedDatabase,
  inTenant,
  startTestCluster,
  withClient,
} from "../packages/db/src/test-db.ts";
import { makeScratchRun } from "./rasad-scratch.ts";

const workerRequire = createRequire(
  new URL("../apps/worker/package.json", import.meta.url).pathname,
);
const pg = workerRequire("pg") as {
  Pool: new (c: object) => ConstructorParameters<typeof Ledger>[0]["pool"];
};
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const runDir = await makeScratchRun("e2e-audit-proof");
const webDir = join(root, "apps/web");
const mailDir = join(runDir, "mail");
const outDir = join(runDir, "screenshots");
const prefix = process.env.SHOT_PREFIX ?? "shot";
const method = process.env.AUDIT_PROOF_METHOD ?? "dns_txt";
if (method !== "dns_txt" && method !== "html_file" && method !== "meta_tag")
  throw new Error("Invalid AUDIT_PROOF_METHOD");
const browserDnsDir = process.env.AUDIT_PROOF_BROWSER_DNS_DIR;
if (browserDnsDir !== undefined) {
  if (
    method !== "dns_txt" ||
    !/^\/tmp\/rasad-scratch\/audit-browser-dns-[a-zA-Z0-9]+$/.test(browserDnsDir) ||
    Object.values(networkInterfaces())
      .flat()
      .some((address) => !address?.internal) ||
    (await readFile("/etc/resolv.conf", "utf8")) !==
      "nameserver 127.0.0.1\noptions timeout:1 attempts:1\n"
  )
    throw new Error("browser DNS rehearsal requires its loopback-only runner");
}
if (!/^[a-zA-Z0-9_-]+$/.test(prefix)) throw new Error("Invalid SHOT_PREFIX");
const chromeBin = process.env.CHROME_BIN ?? "/usr/bin/google-chrome";
const port = 3900 + Math.floor(Math.random() * 90);
const debugPort = 9300 + Math.floor(Math.random() * 90);
const base = `http://127.0.0.1:${String(port)}`;

const cluster = await startTestCluster();
const db = await createMigratedDatabase(cluster);
await installQueues(db.owner, "app_user");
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
const chrome = spawn(
  chromeBin,
  [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--hide-scrollbars",
    `--remote-debugging-port=${String(debugPort)}`,
    `--user-data-dir=${join(runDir, "chrome")}`,
    "about:blank",
  ],
  { stdio: "ignore" },
);

interface Cdp {
  send: (method: string, params?: Record<string, unknown>) => Promise<Record<string, unknown>>;
  close: () => void;
}

async function connectCdp(): Promise<Cdp> {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${String(debugPort)}/json/new?about:blank`, {
        method: "PUT",
      });
      const target = (await res.json()) as { webSocketDebuggerUrl?: string };
      if (target.webSocketDebuggerUrl !== undefined) {
        const socket = new WebSocket(target.webSocketDebuggerUrl);
        await new Promise<void>((resolve, reject) => {
          socket.addEventListener("open", () => {
            resolve();
          });
          socket.addEventListener("error", () => {
            reject(new Error("cdp socket failed"));
          });
        });
        let id = 0;
        const waiting = new Map<number, (value: Record<string, unknown>) => void>();
        socket.addEventListener("message", (event) => {
          const data = JSON.parse(String(event.data)) as {
            id?: number;
            result?: Record<string, unknown>;
          };
          if (data.id !== undefined) waiting.get(data.id)?.(data.result ?? {});
        });
        return {
          send: (method, params = {}) =>
            new Promise((resolve) => {
              id += 1;
              waiting.set(id, resolve);
              socket.send(JSON.stringify({ id, method, params }));
            }),
          close: () => {
            socket.close();
          },
        };
      }
    } catch {
      // Chrome is not ready yet.
    }
    await sleep(500);
  }
  throw new Error("chrome did not start");
}

let failed: unknown;
const teardown: (() => void | Promise<void>)[] = [];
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
  const post = (path: string, body: unknown): Promise<Response> =>
    fetch(`${base}${path}`, {
      method: "POST",
      redirect: "manual",
      headers: { "content-type": "application/json", origin: base },
      body: JSON.stringify(body),
    });
  // Sign up and verify a throwaway user through the real auth API (the "email" is a file under
  // the scratch run mailbox, nothing is sent), then log in and return the session cookie.
  const signUpVerifiedUser = async (): Promise<{ email: string; name: string; value: string }> => {
    const email = `seed-${randomBytes(4).toString("hex")}@example.test`;
    const password = `seed-${randomBytes(9).toString("hex")}`;
    const signup = await post("/api/auth/signup", {
      name: "Seed User",
      email,
      password,
      acceptTerms: true,
      locale: "en",
    });
    if (signup.status !== 202) throw new Error(`signup ${String(signup.status)}`);
    let token: string | undefined;
    for (let i = 0; i < 20 && token === undefined; i += 1) {
      for (const file of await readdir(mailDir).catch(() => [] as string[])) {
        const text = await readFile(join(mailDir, file), "utf8");
        if (text.includes(email)) token = /\/verify\/([A-Za-z0-9_-]+)/.exec(text)?.[1];
      }
      if (token === undefined) await sleep(250);
    }
    if ((await post("/api/auth/verify-email", { token })).status !== 200) throw new Error("verify");
    const login = await post("/api/auth/login", { email, password });
    const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    const name = cookie.split("=")[0] ?? "";
    const value = cookie.slice(name.length + 1);
    if (login.status !== 200 || name === "") throw new Error("login");
    return { email, name, value };
  };
  const first = await signUpVerifiedUser();
  const email = first.email;
  const cookieName = first.name;
  const cookieValue = first.value;

  // Seed straight into the throwaway database as its owner (fake names, example domains only).
  const slug = "demo";
  const ids = await withClient(db.admin, async (c) => {
    const user = await c.query<{ id: string }>("select id from users where email = $1", [email]);
    const userId = user.rows[0]?.id;
    if (userId === undefined) throw new Error("user not found");
    const ws = await c.query<{ id: string }>(
      "insert into workspaces (name, slug, created_by) values ('Demo workspace', $1, $2) returning id",
      [slug, userId],
    );
    const workspaceId = ws.rows[0]?.id;
    if (workspaceId === undefined) throw new Error("workspace");
    await c.query(
      "insert into memberships (workspace_id, user_id, role) values ($1, $2, 'owner')",
      [workspaceId, userId],
    );
    const domain = "example-shop.test";
    const site = await c.query<{ id: string }>(
      "insert into sv_sites (workspace_id, domain, display_name, created_by) values ($1,$2::text,$2::text,$3) returning id",
      [workspaceId, domain, userId],
    );
    const siteId = site.rows[0]?.id;
    if (!siteId) throw new Error("missing pending fixture site");
    return { siteId, domain, workspaceId, userId };
  });

  // Fictional site: four HTML documents, one 404 and one off-site redirect (both free).
  const fixtureDir = join(runDir, "fictional-site");
  const html = (title: string, body: string, lang = " lang='en'"): string =>
    `<html${lang}><head>${title}</head><body>${body}</body></html>`;
  const pagesByPath: Record<string, { status: number; body: string; location?: string }> = {
    "/": {
      status: 200,
      body: html(
        "<title>Example Shop</title>",
        "<h1>Shop</h1><a href='/about'>a</a><a href='/products'>p</a><a href='/missing'>m</a><a href='/out'>o</a>",
      ),
    },
    "/about": { status: 200, body: html("", "<p>About us, no title and no heading.</p>") },
    "/products": {
      status: 200,
      body: html(
        "<title>Products</title>",
        "<h1>One</h1><h1>Two</h1><a href='/products/1'>1</a>",
        "",
      ),
    },
    "/products/1": { status: 200, body: html("<title>Product 1</title>", "<h1>Product 1</h1>") },
  };
  if (method === "html_file") {
    for (const [path, page] of Object.entries(pagesByPath)) {
      const file = join(fixtureDir, path, "index.html");
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, page.body, { flag: "wx" });
    }
  }
  const fetchPage = async (
    u: string,
  ): Promise<{
    status: number;
    contentType: string;
    body: string;
    url: string;
    refusedRedirect?: string;
  }> => {
    const parsed = new URL(u);
    if (parsed.origin !== `https://${ids.domain}`) throw new Error("unexpected fixture origin");
    const path = parsed.pathname;
    if (path === "/robots.txt")
      return Promise.resolve({ status: 404, contentType: "text/plain", body: "", url: u });
    if (path === "/out")
      return Promise.resolve({
        status: 301,
        contentType: "text/html",
        body: "",
        url: u,
        refusedRedirect: "https://elsewhere.test/",
      });
    const p = pagesByPath[path];
    if (p === undefined)
      return Promise.resolve({ status: 404, contentType: "text/html", body: "", url: u });
    const body =
      method === "html_file"
        ? await readFile(join(fixtureDir, path, "index.html"), "utf8")
        : p.body;
    return { status: p.status, contentType: "text/html", body, url: u };
  };
  const pool = new pg.Pool({ ...db.user, max: 4 });
  teardown.unshift(() => pool.end());
  const ledger = new Ledger({ pool });
  const { siteId, domain, workspaceId: wsId, userId } = ids;
  await ledger.grant(wsId, { amount: 100, key: "proof-grant", actorUserId: userId });
  const worker = await startWorker(db.user, {
    crawlEnabled: true,
    audit: { enabled: true, productToken: "ProofOnlyBot", maxPages: 10, maxDepth: 3, fetchPage },
  });

  teardown.unshift(() => worker.stop());
  const cdp = await connectCdp();
  teardown.unshift(() => {
    cdp.close();
  });
  const captureFullPage = async (
    c: Awaited<ReturnType<typeof connectCdp>>,
    width: number,
  ): Promise<{ data: string }> => {
    const measured = (await c.send("Runtime.evaluate", {
      expression: "document.documentElement.scrollHeight",
      returnByValue: true,
    })) as { result?: { value?: number } };
    const height = Math.min(Math.max(Math.ceil(measured.result?.value ?? 800), 800), 16000);
    await c.send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await sleep(500);
    return (await c.send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    })) as { data: string };
  };
  await cdp.send("Network.enable");
  await cdp.send("Network.setCookie", { name: cookieName, value: cookieValue, url: base });
  await cdp.send("Page.enable");
  await mkdir(outDir, { recursive: true });
  const auditPath = `/en/w/${slug}/sites/${siteId}/audit`;
  const shoot = async (name: string, path: string, width: number, label: string): Promise<void> => {
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send("Page.navigate", { url: `${base}${path}` });
    await sleep(2500);
    const shot = await captureFullPage(cdp, width);
    await writeFile(
      join(outDir, `${prefix}-${name}-${label}.png`),
      Buffer.from(shot.data, "base64"),
    );
  };
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false,
  });
  const auditStart = async (disabled: boolean) => {
    await cdp.send("Page.navigate", { url: `${base}${auditPath}` });
    for (let i = 0; i < 40; i += 1) {
      const button = (await cdp.send("Runtime.evaluate", {
        expression: `(() => { const b = document.querySelector('main form button[type="submit"]');
          return location.pathname === ${JSON.stringify(auditPath)} && b?.textContent.trim() === 'Start an audit'
            ? b.disabled : null; })()`,
        returnByValue: true,
      })) as { result?: { value?: boolean | null } };
      if (button.result?.value === disabled) return;
      await sleep(250);
    }
    throw new Error(`audit start control did not become ${disabled ? "disabled" : "enabled"}`);
  };
  await auditStart(true);
  const sitePath = `/en/w/${slug}/sites/${siteId}`;
  const scope = { workspaceId: wsId, userId };
  const evaluate = async (expression: string) => {
    const result = (await cdp.send("Runtime.evaluate", { expression, returnByValue: true })) as {
      result?: { value?: boolean };
    };
    return result.result?.value === true;
  };
  const waitFor = async (expression: string, failure: string) => {
    for (let i = 0; i < 40; i += 1) {
      if (await evaluate(expression)) return;
      await sleep(250);
    }
    throw new Error(failure);
  };
  const requestChallenge = async () => {
    await cdp.send("Page.navigate", { url: `${base}${sitePath}` });
    await waitFor(
      `location.pathname === ${JSON.stringify(sitePath)} && Boolean(document.querySelector('main select[name="method"]'))`,
      "ownership form not found",
    );
    if (
      !(await evaluate(`(() => {
    const select = document.querySelector('main select[name="method"]');
    const button = select?.form?.querySelector('button[type="submit"]');
    if (!button || button.disabled) return false;
    select.value = ${JSON.stringify(method)};
    select.dispatchEvent(new Event('change', { bubbles: true }));
    button.click();
    return true;
  })()`))
    )
      throw new Error("ownership challenge was not submitted");
    await waitFor(
      `location.pathname === ${JSON.stringify(sitePath)} && Boolean(document.querySelector('main input[name="verificationId"]'))`,
      "ownership challenge was not rendered",
    );
    const challenge = await withClient(db.user, (c) =>
      inTenant(c, scope, () => latestVerification(c, wsId, siteId)),
    );
    if (challenge?.status !== "pending" || challenge.method !== method)
      throw new Error("ownership form did not create the expected pending challenge");
    const { instruction } = describeChallenge(domain, method, challenge.token);
    if (
      !(await evaluate(`(() => {
    const field = document.querySelector('main input[name="verificationId"]');
    const codes = Array.from(field?.closest('section')?.querySelectorAll('dd code') ?? [], (code) => code.textContent.trim());
    return field?.value === ${JSON.stringify(challenge.id)} && codes[0] === ${JSON.stringify(instruction.where)} && codes[1] === ${JSON.stringify(instruction.value)};
  })()`))
    )
      throw new Error("displayed ownership challenge did not match the stored challenge");
    return { challenge, instruction };
  };
  const { challenge, instruction } = await requestChallenge();
  if (browserDnsDir !== undefined) {
    const submitCheck = async (id: string, query: string) => {
      if (
        !(await evaluate(`(() => {
        const field = document.querySelector('main input[name="verificationId"]');
        const button = field?.form?.querySelector('button[type="submit"]');
        if (field?.value !== ${JSON.stringify(id)} || !button || button.disabled) return false;
        button.click();
        return true;
      })()`))
      )
        throw new Error("browser Check button was not submitted");
      await waitFor(
        `location.pathname === ${JSON.stringify(sitePath)} && location.search === ${JSON.stringify(query)}`,
        "browser Check did not show the expected outcome",
      );
    };
    await submitCheck(challenge.id, "?result=failed&code=not_found");
    const rejected = await withClient(db.user, (c) =>
      inTenant(c, scope, () => latestVerification(c, wsId, siteId)),
    );
    if (
      rejected?.id !== challenge.id ||
      rejected.status !== "failed" ||
      rejected.failureCode !== "not_found"
    )
      throw new Error("missing TXT was not persisted as failed for the submitted challenge");
    const failedShot = await captureFullPage(cdp, 1280);
    await writeFile(
      join(outDir, `${prefix}-ownership-check-missing.png`),
      Buffer.from(failedShot.data, "base64"),
    );
    await auditStart(true);
    const next = await requestChallenge();
    if (next.challenge.id === challenge.id)
      throw new Error("Check retry reused the finalized challenge");
    await writeFile(join(browserDnsDir, "txt"), `${next.instruction.value}\n`);
    await submitCheck(next.challenge.id, "?result=verified");
    const accepted = await withClient(db.user, (c) =>
      inTenant(c, scope, () => latestVerification(c, wsId, siteId)),
    );
    if (accepted?.id !== next.challenge.id || accepted.status !== "verified")
      throw new Error("browser Check did not persist the verified challenge");
    const acceptedShot = await captureFullPage(cdp, 1280);
    await writeFile(
      join(outDir, `${prefix}-ownership-check-verified.png`),
      Buffer.from(acceptedShot.data, "base64"),
    );
    process.stdout.write(
      "PROOF browser Check passed: absent TXT refused, new exact local TXT verified\n",
    );
  } else {
    const now = new Date();
    const proofFile = join(fixtureDir, FILE_PATH);
    const metaHome = join(fixtureDir, "meta-home.html");
    let serveIncorrectFile = false;
    let metaServed: "absent" | "wrong" | "exact" = "exact";
    const verify = createVerifier({
      fetchUrl: async (url) => {
        if (method === "html_file" && url === `https://${domain}${FILE_PATH}`) {
          try {
            const body = await readFile(proofFile);
            return {
              status: 200,
              body: serveIncorrectFile ? Buffer.from("not the proof") : body,
              url,
            };
          } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
            return { status: 404, body: Buffer.alloc(0), url };
          }
        }
        if (method === "meta_tag" && url === `https://${domain}/`) {
          if (metaServed === "exact") return { status: 200, body: await readFile(metaHome), url };
          const tag =
            metaServed === "wrong" ? `<meta name="${META_NAME}" content="not-the-token">` : "";
          return {
            status: 200,
            body: Buffer.from(
              `<html><head><title>Example Shop</title>${tag}</head><body></body></html>`,
            ),
            url,
          };
        }
        throw new Error("unexpected fixture URL");
      },
      resolveTxt: (name) =>
        Promise.resolve(
          method === "dns_txt" && name === instruction.where ? [[instruction.value]] : [],
        ),
    });
    const checkProof = () =>
      verify({ domain, method, token: challenge.token, expiresAt: challenge.expiresAt, now });
    if (method === "html_file") {
      const absent = await checkProof();
      if (absent.ok || absent.code !== "not_found")
        throw new Error("missing proof file was not refused");
      await mkdir(dirname(proofFile), { recursive: true });
      await writeFile(proofFile, `${instruction.value}\n`, { flag: "wx" });
      serveIncorrectFile = true;
      const mismatch = await checkProof();
      if (mismatch.ok || mismatch.code !== "mismatch")
        throw new Error("wrong proof file was not refused");
      serveIncorrectFile = false;
      await auditStart(true);
    }
    if (method === "meta_tag") {
      metaServed = "absent";
      const absent = await checkProof();
      if (absent.ok || absent.code !== "not_found")
        throw new Error("page without the meta tag was not refused");
      await mkdir(fixtureDir, { recursive: true });
      await writeFile(
        metaHome,
        `<html><head><meta name="${META_NAME}" content="${challenge.token}"></head><body><h1>Shop</h1></body></html>\n`,
        { flag: "wx" },
      );
      metaServed = "wrong";
      const mismatch = await checkProof();
      if (mismatch.ok || mismatch.code !== "mismatch")
        throw new Error("wrong meta tag content was not refused");
      metaServed = "exact";
      await auditStart(true);
    }
    const outcome = await checkProof();
    const recorded = await withClient(db.user, (c) =>
      inTenant(c, scope, () =>
        recordVerification(c, { verificationId: challenge.id, outcome, now }),
      ),
    );
    if (recorded !== "verified")
      throw new Error("fictional ownership proof did not verify the site");
  }
  await auditStart(false);
  await cdp.send("Runtime.evaluate", {
    expression: "document.querySelector('main form button:not([disabled])')?.click()",
  });
  const producer = createBoss(db.user, { supervise: false });
  producer.on("error", () => undefined);
  await producer.start();
  try {
    let sent = 0;
    for (let i = 0; i < 40 && sent === 0; i += 1) {
      const pass = await dispatchQueuedRuns(producer, {
        minAgeSeconds: 0,
        limit: 1,
        list: (age, limit) => withClient(db.user, (c) => listQueuedRunsForDispatch(c, age, limit)),
      });
      if (pass.failed || pass.duplicates) throw new Error("fixture dispatch failed or duplicated");
      sent = pass.sent;
      if (!sent) await sleep(250);
    }
    if (sent !== 1) throw new Error("fixture dispatcher did not send exactly one job");
  } finally {
    await producer.stop({ graceful: false, close: true });
  }
  // Wait for the worker to finish the run (up to 60 s).
  let status = "";
  for (let i = 0; i < 120 && status !== "completed" && status !== "failed"; i += 1) {
    await sleep(500);
    status = await withClient(
      db.admin,
      async (c) =>
        (
          await c.query<{ s: string }>(
            "select status::text as s from sv_audit_runs where site_id=$1 order by created_at desc limit 1",
            [siteId],
          )
        ).rows[0]?.s ?? "none",
    );
  }
  const counts = await withClient(db.admin, async (c) => {
    const f = await c.query<{ n: number }>(
      "select count(*)::int as n from sv_audit_findings f join sv_audit_runs r on r.id=f.run_id where r.site_id=$1",
      [siteId],
    );
    const r = await c.query<{ pages_found: number }>(
      "select pages_found from sv_audit_runs where site_id=$1 order by created_at desc limit 1",
      [siteId],
    );
    return { findings: f.rows[0]?.n ?? 0, pages: r.rows[0]?.pages_found ?? 0 };
  });
  const balance = await ledger.balance(wsId);
  if (status !== "completed" || counts.pages !== 6 || counts.findings !== 21 || balance !== 96)
    throw new Error("fixture result or credit balance did not match expectations");
  process.stdout.write(
    `PROOF challenge_form=passed ownership=verified method=${method} dispatch=1 status=${status} pages_found=${String(counts.pages)} findings=${String(counts.findings)} balance=${String(balance)} (granted 100)\n`,
  );
  // Result access is part of the rehearsal: prove the ordinary page refuses non-members,
  // using only throwaway accounts on the loopback app and never attempting mutations.
  const outsider = await signUpVerifiedUser();
  const anonymous = await fetch(`${base}${auditPath}`, { redirect: "manual" });
  const nonmember = await fetch(`${base}${auditPath}`, {
    redirect: "manual",
    headers: { cookie: `${outsider.name}=${outsider.value}` },
  });
  const login = new URL(anonymous.headers.get("location") ?? "", base);
  if (
    anonymous.status !== 307 ||
    login.origin !== base ||
    login.pathname !== "/en/login" ||
    nonmember.status !== 404
  )
    throw new Error(
      `unexpected result access status: anonymous=${String(anonymous.status)}, nonmember=${String(nonmember.status)}`,
    );
  for (const denied of [anonymous, nonmember]) {
    const body = await denied.text();
    if (body.includes(domain) || body.includes("Credits used"))
      throw new Error("denied response contained fixture audit data");
  }
  process.stdout.write(
    "PROOF completed audit result denied to anonymous visitor and signed-in nonmember\n",
  );
  const localized = {
    en: { dir: "ltr", labels: ["Pages checked", "Findings", "Credits used"] },
    ar: { dir: "rtl", labels: ["الصفحات المفحوصة", "الملاحظات", "الأرصدة المستخدمة"] },
  } as const;
  for (const [language, expected] of Object.entries(localized)) {
    const path = `/${language}/w/${slug}/sites/${siteId}/audit`;
    for (const [label, width] of [
      ["wide", 1280],
      ["narrow", 420],
    ] as const) {
      await shoot(`proof-audit-results-${language}`, path, width, label);
      const proof = (await cdp.send("Runtime.evaluate", {
        expression: `(() => {
          const root = document.documentElement;
          const values = Array.from(document.querySelectorAll('main section[aria-labelledby="report-title"] dl dt'));
          const labels = ${JSON.stringify(expected.labels)};
          const digits = (value) => value?.trim().replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
          return location.pathname === ${JSON.stringify(path)} && root.lang === ${JSON.stringify(language)} &&
            root.dir === ${JSON.stringify(expected.dir)} && root.scrollWidth === root.clientWidth &&
            labels.every((name, i) => digits(values.find((dt) => dt.textContent.trim() === name)?.nextElementSibling?.textContent) === ['6', '21', '4'][i]);
        })()`,
        returnByValue: true,
      })) as { result?: { value?: boolean } };
      if (proof.result?.value !== true)
        throw new Error(`result labels, totals, or layout failed for ${language}/${label}`);
      if (language === "en") await shoot("proof-credits-en", `/en/w/${slug}/credits`, width, label);
    }
  }
  process.stdout.write("PROOF browser results passed: en/ltr and ar/rtl, wide and narrow\n");
} catch (error) {
  failed = error;
} finally {
  for (const close of teardown) {
    try {
      await close();
    } catch (error) {
      failed ??= error;
    }
  }
  chrome.kill("SIGTERM");
  server.kill("SIGTERM");
  await db.drop().catch(() => undefined);
  await cluster.stop().catch(() => undefined);
}
if (failed !== undefined) {
  process.stderr.write(
    `e2e-audit-proof failed: ${failed instanceof Error ? failed.message : "unknown"}\n`,
  );
  process.exit(1);
}
process.stdout.write("e2e-audit-proof: done\n");
process.exit(0);
