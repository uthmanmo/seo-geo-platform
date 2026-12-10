// TEST-ONLY, LOCAL-ONLY. Starts a throwaway PostgreSQL, applies the migrations, starts the BUILT web
// app against it, creates a fake verified user through the real auth API (the "email" is a file
// under the scratch run mailbox, nothing is sent), seeds one workspace and three fake sites straight into
// the throwaway database, then drives headless Chrome with that session to screenshot the signed-in
// Sites and Site detail screens in English and Arabic. Nothing leaves this computer. The crawl flag
// stays off. Run after `pnpm build`:  node --experimental-strip-types scripts/seed-screenshots.ts
// (or tsx). Output: /tmp/rasad-scratch/seed-screenshots-*/screenshots/<SHOT_PREFIX>-*.png
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
  createMigratedDatabase,
  startTestCluster,
  withClient,
} from "../packages/db/src/test-db.ts";
import { AiQuota, AiTracking, Ledger } from "../packages/credits/src/index.ts";
import { makeScratchRun } from "./rasad-scratch.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const runDir = await makeScratchRun("seed-screenshots");
const webDir = join(root, "apps/web");
const mailDir = join(runDir, "mail");
const outDir = join(runDir, "screenshots");
const pg = createRequire(join(root, "packages/credits/package.json"))("pg") as typeof import("pg");
const prefix = process.env.SHOT_PREFIX ?? "shot";
if (!/^[a-zA-Z0-9_-]+$/.test(prefix)) throw new Error("Invalid SHOT_PREFIX");
const chromeBin = process.env.CHROME_BIN ?? "/usr/bin/google-chrome";
const port = 3900 + Math.floor(Math.random() * 90);
const debugPort = 9300 + Math.floor(Math.random() * 90);
const base = `http://127.0.0.1:${String(port)}`;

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
    CREDITS_MONTHLY_BASIC: "1000",
    CREDITS_MONTHLY_PRO: "5000",
    CREDITS_MONTHLY_AGENCY: "20000",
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
    const site = async (domain: string, status: string): Promise<string> => {
      const r = await c.query<{ id: string }>(
        `insert into sv_sites (workspace_id, domain, display_name, status, verified_at, created_by)
         values ($1, $2, $3, $4, case when $4 = 'verified' then now() end, $5) returning id`,
        [workspaceId, domain, domain, status, userId],
      );
      const id = r.rows[0]?.id;
      if (id === undefined) throw new Error("site");
      return id;
    };
    const verified = await site("example-shop.test", "verified");
    const pending = await site("example-blog.test", "pending");
    await site("example-docs.test", "pending");
    await c.query(
      `insert into sv_site_verifications (workspace_id, site_id, method, token, expires_at)
       values ($1, $2, 'dns_txt', $3, now() + interval '3 days')`,
      [workspaceId, pending, randomBytes(32).toString("base64url")],
    );
    const queuedSite = await site("example-news.test", "verified");
    await c.query(
      "insert into sv_audit_runs (workspace_id, site_id, requested_by) values ($1, $2, $3)",
      [workspaceId, queuedSite, userId],
    );
    // A finished audit with a recorded ledger charge: 6 pages checked, 4 analyzed and charged.
    const doneSite = await site("example-store.test", "verified");
    // An older completed run with a slightly different findings set, so the audit page shows the
    // what-changed diff (US-1.4): viewport_missing and eeat_no_date are resolved, the rest is new.
    const prev = await c.query<{ id: string }>(
      `insert into sv_audit_runs (workspace_id, site_id, requested_by, created_at)
       values ($1, $2, $3, now() - interval '8 days') returning id`,
      [workspaceId, doneSite, userId],
    );
    const prevRun = prev.rows[0]?.id;
    if (prevRun === undefined) throw new Error("prev run");
    await c.query(
      "update sv_audit_runs set status='running', started_at=now() - interval '8 days' + interval '1 minute' where id=$1",
      [prevRun],
    );
    for (const [u, code] of [
      ["https://example-store.test/", "title_missing"],
      ["https://example-store.test/a", "title_missing"],
      ["https://example-store.test/b", "noindex"],
      ["https://example-store.test/", "eeat_no_contact_link"],
      ["https://example-store.test/d", "viewport_missing"],
      ["https://example-store.test/a", "eeat_no_date"],
    ] as const) {
      await c.query(
        "insert into sv_audit_findings (workspace_id, run_id, url, source, code, created_at) values ($1,$2,$3,'html',$4, now() - interval '8 days')",
        [workspaceId, prevRun, u, code],
      );
    }
    await c.query(
      "update sv_audit_runs set status='completed', pages_found=5, finished_at=now() - interval '8 days' + interval '2 minutes' where id=$1",
      [prevRun],
    );
    const done = await c.query<{ id: string }>(
      `insert into sv_audit_runs (workspace_id, site_id, requested_by)
       values ($1, $2, $3) returning id`,
      [workspaceId, doneSite, userId],
    );
    const doneRun = done.rows[0]?.id;
    if (doneRun === undefined) throw new Error("done run");
    await c.query("update sv_audit_runs set status='running', started_at=now() where id=$1", [
      doneRun,
    ]);

    for (const [u, code] of [
      ["https://example-store.test/", "title_missing"],
      ["https://example-store.test/a", "title_missing"],
      ["https://example-store.test/b", "h1_missing"],
      ["https://example-store.test/b", "noindex"],
      ["https://example-store.test/c", "canonical_missing"],
      ["https://example-store.test/c", "description_missing"],
      ["https://example-store.test/", "description_missing"],
      ["https://example-store.test/a", "jsonld_invalid"],
      ["https://example-store.test/", "aeo_no_question_headings"],
      ["https://example-store.test/b", "aeo_question_no_answer"],
      ["https://example-store.test/", "ai_crawler_blocked"],
      ["https://example-store.test/a", "nojs_no_content"],
      ["https://example-store.test/c", "eeat_no_author"],
      ["https://example-store.test/", "eeat_no_contact_link"],
    ] as const) {
      await c.query(
        "insert into sv_audit_findings (workspace_id, run_id, url, source, code) values ($1,$2,$3,'html',$4)",
        [workspaceId, doneRun, u, code],
      );
    }
    await c.query(
      "update sv_audit_runs set status='completed', pages_found=6, finished_at=now() where id=$1",
      [doneRun],
    );
    const resv = await c.query<{ id: string }>(
      "insert into credit_reservations (workspace_id, amount, status, expires_at) values ($1, 100, 'committed', now() + interval '1 hour') returning id",
      [workspaceId],
    );
    await c.query(
      "insert into credit_ledger (workspace_id, kind, amount, reservation_id, idempotency_key, meta) values ($1,'commit',0,$2,$3,$4)",
      [workspaceId, resv.rows[0]?.id, `audit-run:${doneRun}:commit`, JSON.stringify({ actual: 4 })],
    );
    return { verified, pending, queuedSite, doneSite };
  });

  // Usage view data (ADR-016 slice 4, owner 2026-12-09): a Pro-sized month with a plan grant, bought
  // credits, a charged AI check, a fully returned one, a partly returned audit, a running action, and
  // some tracking quota use. Fake data in the throwaway database only.
  {
    const appPool = new pg.Pool({ ...db.user, max: 2 });
    const ledger = new Ledger({ pool: appPool });
    const quota = new AiQuota({ pool: appPool });
    const seeded = await withClient(db.admin, async (c) => {
      const w = await c.query<{ id: string; created_by: string }>(
        "select id, created_by from workspaces where slug = $1",
        [slug],
      );
      return w.rows[0];
    });
    if (seeded === undefined) throw new Error("seeded workspace");
    const wsId = seeded.id;
    const actorUserId = seeded.created_by;
    const period = new Date().toISOString().slice(0, 7);
    await ledger.grant(wsId, { amount: 5000, key: `monthly:${period}:grant`, actorUserId });
    await ledger.purchase(wsId, { amount: 500, key: "seed:purchase:1", actorUserId });
    const chk = await ledger.reserve(wsId, { amount: 10, key: "check:seed1:reserve" });
    await ledger.commit(wsId, chk.reservationId, 10, "check:seed1:commit");
    await ledger.refund(wsId, chk.reservationId, 4, "check:seed1:refund");
    const aud = await ledger.reserve(wsId, { amount: 50, key: "audit-run:seed2:reserve" });
    await ledger.commit(wsId, aud.reservationId, 30, "audit-run:seed2:commit");
    const failedCheck = await ledger.reserve(wsId, { amount: 10, key: "check:seed3:reserve" });
    await ledger.release(wsId, failedCheck.reservationId, "check:seed3:release");
    await ledger.reserve(wsId, { amount: 15, key: "check:seed4:reserve" });
    for (let i = 0; i < 12; i += 1) {
      await quota.claim(wsId, {
        plan: "pro",
        promptId: randomUUID(),
        engine: i % 2 === 0 ? "seed-a" : "seed-b",
        at: new Date(),
        key: `track:seed:${String(i)}`,
      });
    }
    // Tracked prompts page (ADR-016 slice B part 3): a Pro workspace with three prompts, one paused, and
    // three weeks of fake results from fake engines (no network). Fake data in the throwaway database only.
    await withClient(db.admin, (c) =>
      c.query("update workspaces set plan = 'pro' where id = $1", [wsId]),
    );
    {
      const tracking = new AiTracking({ pool: appPool, quota });
      const mk = async (prompt: string, target: string, lang: "ar" | "en") => {
        const r = await tracking.createPrompt(wsId, { plan: "pro", prompt, lang, target });
        if (!r.ok) throw new Error("seed prompt");
        return r.id;
      };
      await mk("best online shoe store in Jeddah", "acme-shoes.example", "en");
      await mk("أفضل متجر أحذية إلكتروني في جدة", "acme-shoes.example", "ar");
      const paused = await mk("cheap running shoes Saudi Arabia", "acme-shoes.example", "en");
      let round = 0;
      const engine = (id: string) => ({
        id,
        ask: () => {
          round += 1;
          return Promise.resolve({
            mentioned: (round * 7) % 5 > 1,
            sources: [{ url: "https://news.example.test/shoes" }],
          });
        },
      });
      for (const days of [14, 7, 0]) {
        await tracking.runWeek(wsId, {
          plan: "pro",
          engines: [engine("seed-a"), engine("seed-b"), engine("seed-c")],
          at: new Date(Date.now() - days * 86_400_000),
        });
      }
      await mk("never tracked yet", "acme-shoes.example", "en");
      await tracking.setActive(wsId, "pro", paused, false);
    }
    // Two Agency-sized workspaces for the monthly AI check limit message: near (340 of 400) and full (400).
    const agency: Record<string, string> = {};
    for (const [name, checks] of [
      ["near", 340],
      ["full", 400],
    ] as const) {
      const id = await withClient(db.admin, async (c) => {
        const w = await c.query<{ id: string }>(
          "insert into workspaces (name, slug, created_by) values ($1, $2, $3) returning id",
          [`Agency ${name}`, `cap-${name}`, actorUserId],
        );
        const wid = w.rows[0]?.id;
        if (wid === undefined) throw new Error("agency workspace");
        await c.query(
          "insert into memberships (workspace_id, user_id, role) values ($1, $2, 'owner')",
          [wid, actorUserId],
        );
        return wid;
      });
      await ledger.grant(id, { amount: 20000, key: `monthly:${period}:grant`, actorUserId });
      for (let i = 0; i < checks; i += 1) {
        const r = await ledger.reserve(id, { amount: 10, key: `check:cap${String(i)}:reserve` });
        await ledger.commit(id, r.reservationId, 10, `check:cap${String(i)}:commit`);
      }
      agency[name] = id;
    }
    // Two stored AI checks (ADR-016 slice 5 screens): a full one with sources and a partial one.
    await withClient(db.admin, async (c) => {
      const rows: [string, string, number, number, number, number, string][] = [
        [
          "best online shoe store in Jeddah",
          "acme-shoes.example",
          3,
          3,
          2,
          10,
          JSON.stringify([
            { url: "https://news.example.test/shoe-guide", title: "Shoe buying guide" },
            { url: "https://reviews.example.test/jeddah" },
          ]),
        ],
        ["أفضل متجر أحذية إلكتروني في جدة", "acme-shoes.example", 3, 2, 1, 7, "[]"],
      ];
      for (const [prompt, target, requested, returned, mentioned, charged, sources] of rows) {
        await c.query(
          "insert into ai_check_results (workspace_id, check_id, requested_by, prompt, lang, target, cost_class, requested, returned, mentioned, credits_charged, sources) values ($1,$2,$3,$4,'en',$5,'standard',$6,$7,$8,$9,$10::jsonb)",
          [
            wsId,
            randomUUID(),
            actorUserId,
            prompt,
            target,
            requested,
            returned,
            mentioned,
            charged,
            sources,
          ],
        );
      }
    });
    await appPool.end();
  }

  const cdp = await connectCdp();
  // Full-page capture without captureBeyondViewport: Chrome's beyond-viewport compositing shifts
  // RTL pages (u17 false alarm, docs/STATE.md 2026-12-08). Resize the viewport to the page's
  // scroll height, then capture the viewport only.
  const captureFullPage = async (
    c: Awaited<ReturnType<typeof connectCdp>>,
    width: number,
  ): Promise<{ data: string }> => {
    const measured = (await c.send("Runtime.evaluate", {
      expression: "document.documentElement.scrollHeight",
      returnByValue: true,
    })) as { result?: { value?: number } };
    // Optional SHOT_CLIP_TO: stop the capture just below that element (a long history would bury it).
    const clipTo = process.env.SHOT_CLIP_TO;
    const clipped =
      clipTo === undefined
        ? null
        : ((await c.send("Runtime.evaluate", {
            expression: `(() => { const e = document.querySelector(${JSON.stringify(clipTo)}); return e ? Math.ceil(e.getBoundingClientRect().bottom + window.scrollY + 90) : null; })()`,
            returnByValue: true,
          })) as { result?: { value?: number | null } });
    const height = Math.min(
      Math.max(Math.ceil(clipped?.result?.value ?? measured.result?.value ?? 800), 400),
      16000,
    );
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
  const shots: [string, string][] = [];
  for (const lang of ["en", "ar"]) {
    shots.push([`pricing-${lang}`, `/${lang}/pricing`]);
    shots.push([`mcp-${lang}`, `/${lang}/mcp`]);
    shots.push([`home-${lang}`, `/${lang}`]);
    shots.push([`free-audit-${lang}`, `/${lang}/free-audit?domain=Example.com`]);
    shots.push([`today-${lang}`, `/${lang}/w/${slug}/today`]);
    shots.push([`sites-${lang}`, `/${lang}/w/${slug}/sites`]);
    shots.push([`site-verified-${lang}`, `/${lang}/w/${slug}/sites/${ids.verified}`]);
    shots.push([`site-pending-${lang}`, `/${lang}/w/${slug}/sites/${ids.pending}`]);
    shots.push([`settings-${lang}`, `/${lang}/w/${slug}/settings`]);
    shots.push([`members-${lang}`, `/${lang}/w/${slug}/members`]);
    shots.push([`credits-${lang}`, `/${lang}/w/${slug}/credits`]);
    shots.push([`aiprompts-${lang}`, `/${lang}/w/${slug}/ai-prompts`]);
    shots.push([`sidebar-aiprompts-${lang}`, `/${lang}/w/${slug}/ai-prompts`]);
    shots.push([`aiprompts-limit-${lang}`, `/${lang}/w/${slug}/ai-prompts?error=prompt_limit`]);
    shots.push([`aicheck-${lang}`, `/${lang}/w/${slug}/ai-check`]);
    shots.push([`aicheck-limit-${lang}`, `/${lang}/w/${slug}/ai-check?error=monthly_check_limit`]);
    shots.push([`cap-near-${lang}`, `/${lang}/w/cap-near/credits`]);
    shots.push([`cap-full-${lang}`, `/${lang}/w/cap-full/credits`]);
    shots.push([
      `settings-export-error-${lang}`,
      `/${lang}/w/${slug}/settings?exportError=password`,
    ]);
    shots.push([`audit-empty-${lang}`, `/${lang}/w/${slug}/sites/${ids.verified}/audit`]);
    shots.push([`audit-pending-${lang}`, `/${lang}/w/${slug}/sites/${ids.pending}/audit`]);
    for (const page of [
      "terms",
      "privacy",
      "contact",
      "signup",
      "login",
      "forgot",
      "verify",
      "crawler",
      "free-trial",
    ]) {
      shots.push([`${page}-${lang}`, `/${lang}/${page}`]);
    }
    shots.push([`audit-done-${lang}`, `/${lang}/w/${slug}/sites/${ids.doneSite}/audit`]);
    shots.push([`audit-queued-${lang}`, `/${lang}/w/${slug}/sites/${ids.queuedSite}/audit`]);
    shots.push([`login-mfa-${lang}`, `/${lang}/login/mfa`]);
    // The token is only checked on submit, so a seed token renders the real reset form.
    shots.push([`reset-${lang}`, `/${lang}/reset/seed-token`]);
  }
  // Press the real start button once (English, wide): it only creates a queued run in the
  // throwaway database. Nothing is crawled: the crawl switch is off and no worker runs.
  const startPath = `/en/w/${slug}/sites/${ids.verified}/audit`;
  const afterStart = async (label: string, width: number): Promise<void> => {
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send("Page.navigate", { url: `${base}${startPath}` });
    await sleep(2500);
    await cdp.send("Runtime.evaluate", {
      expression: "document.querySelector('main form button:not([disabled])')?.click()",
    });
    await sleep(3000);
    const shot = await captureFullPage(cdp, width);
    await writeFile(
      join(outDir, `${prefix}-audit-started-en-${label}.png`),
      Buffer.from(shot.data, "base64"),
    );
  };
  const only = process.env.SHOT_ONLY === undefined ? null : new RegExp(process.env.SHOT_ONLY);
  if (only === null || only.test("audit-started-en")) await afterStart("wide", 1280);
  // MFA enrollment state (slice 3): click Enable in the settings security section. The click calls
  // the real mfa-enroll-start endpoint on the throwaway database, so the QR and manual key render.
  // Arabic first: after enrollment starts, a second click restarts it, so both locales can shoot.
  const mfaEnroll = async (lang: string, label: string, width: number): Promise<void> => {
    if (only !== null && !only.test(`settings-mfa-enroll-${lang}`)) return;
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send("Page.navigate", { url: `${base}/${lang}/w/${slug}/settings` });
    // Wait until the new document has committed: Runtime.evaluate can otherwise run in the
    // previous page while the heavy settings page is still loading.
    for (let i = 0; i < 30; i += 1) {
      const at = (await cdp.send("Runtime.evaluate", {
        expression: "location.pathname.endsWith('/settings') ? 'yes' : 'no'",
        returnByValue: true,
      })) as { result?: { value?: string } };
      if (at.result?.value === "yes") break;
      await sleep(1000);
    }
    await sleep(2000);
    // Click Enable, retrying until hydration has attached the handler and the QR has rendered.
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const diag = (await cdp.send("Runtime.evaluate", {
        expression:
          "(() => { const h = document.querySelector('#security-title'); const sec = h ? h.closest('section') : null; const b = sec ? sec.querySelector('button') : null; if (!b) return 'no-button'; b.click(); return 'clicked: ' + (b.textContent ?? ''); })()",
        returnByValue: true,
      })) as { result?: { value?: string } };
      process.stdout
        .write(`mfa-enroll ${lang} attempt ${String(attempt)}: ${diag.result?.value ?? "?"}
`);
      await sleep(1800);
      const seen = (await cdp.send("Runtime.evaluate", {
        expression:
          "(() => { const h = document.querySelector('#security-title'); const sec = h ? h.closest('section') : null; if (!sec) return 'no-section'; if (sec.querySelector('img')) return 'qr'; const err = sec.querySelector('[role=alert]'); if (err) return 'error: ' + (err.textContent ?? ''); return sec.querySelector('input') ? 'form' : 'waiting'; })()",
        returnByValue: true,
      })) as { result?: { value?: string } };
      process.stdout.write(`  state: ${seen.result?.value ?? "?"}
`);
      if (seen.result?.value === "qr") break;
    }
    await sleep(1500);
    const shot = await captureFullPage(cdp, width);
    await writeFile(
      join(outDir, `${prefix}-settings-mfa-enroll-${lang}-${label}.png`),
      Buffer.from(shot.data, "base64"),
    );
  };
  await mfaEnroll("ar", "wide", 1280);
  await mfaEnroll("ar", "narrow", 420);
  await mfaEnroll("en", "wide", 1280);
  await mfaEnroll("en", "narrow", 420);
  const takeShot = async (name: string, path: string): Promise<void> => {
    if (only !== null && !only.test(name)) return;
    for (const [label, width] of [
      ["wide", 1280],
      ["narrow", 420],
    ] as const) {
      await cdp.send("Emulation.setDeviceMetricsOverride", {
        width,
        height: 800,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await cdp.send("Page.navigate", { url: `${base}${path}` });
      await sleep(2500);
      if (process.env.SHOT_OPEN_DETAILS === "1") {
        // Optional: expand every collapsed details block, so guidance text shows in the shot.
        await cdp.send("Runtime.evaluate", {
          expression:
            "document.querySelectorAll('main details').forEach((d) => { d.open = true; })",
        });
        await sleep(300);
      }
      if (process.env.SHOT_OPEN_MENU === "1") {
        // Optional: open the narrow-screen header menu, so the sheet shows in the shot.
        await cdp.send("Runtime.evaluate", {
          expression: "document.querySelector('button[aria-controls=\"public-menu\"]')?.click()",
        });
        await sleep(300);
      }
      const shot = await captureFullPage(cdp, width);
      await writeFile(
        join(outDir, `${prefix}-${name}-${label}.png`),
        Buffer.from(shot.data, "base64"),
      );
    }
  };
  if (process.env.SHOT_THEME === "dark" || process.env.SHOT_THEME === "light") {
    await cdp.send("Network.setCookie", {
      name: "theme",
      value: process.env.SHOT_THEME,
      url: base,
    });
  }
  for (const [name, path] of shots) {
    await takeShot(name, path);
  }
  // Onboarding only shows to a signed-in user with no workspace: the seeded owner is
  // redirected away from it, so these shots sign in as a second throwaway user.
  if (only === null || only.test("onboarding-en") || only.test("onboarding-ar")) {
    const second = await signUpVerifiedUser();
    await cdp.send("Network.setCookie", { name: second.name, value: second.value, url: base });
    for (const lang of ["en", "ar"]) {
      await takeShot(`onboarding-${lang}`, `/${lang}/onboarding`);
    }
  }
  cdp.close();
} catch (error) {
  failed = error;
} finally {
  chrome.kill("SIGTERM");
  server.kill("SIGTERM");
  await db.drop().catch(() => undefined);
  await cluster.stop().catch(() => undefined);
}
if (failed !== undefined) {
  process.stderr.write(
    `seed-screenshots failed: ${failed instanceof Error ? failed.message : "unknown"}\n`,
  );
  process.exit(1);
}
process.stdout.write(`seed-screenshots: done (${outDir})\n`);
process.exit(0);
