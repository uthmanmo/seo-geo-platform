// X13b: starts a throwaway PostgreSQL (or the CI container when CI_DATABASE_URL is set), applies
// the migrations, starts the BUILT web app against it, then runs the Playwright journeys in
// apps/e2e against it and tears everything down. Run after `pnpm build`:  pnpm e2e:browser
// Mail goes to files (NODE_ENV=test file provider); the tests read the verification link from there.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { createMigratedDatabase, startTestCluster } from "../packages/db/src/test-db.ts";
import { makeScratchRun } from "./rasad-scratch.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const runDir = await makeScratchRun("e2e-browser");
const webDir = join(root, "apps/web");
const e2eDir = join(root, "apps/e2e");
const port = 3900 + Math.floor(Math.random() * 90);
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
  },
  stdio: "ignore",
});

let code = 1;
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
  const pwBin = createRequire(join(e2eDir, "package.json")).resolve("@playwright/test/cli");
  const args = [
    pwBin,
    "test",
    "--config",
    join(e2eDir, "playwright.config.ts"),
    ...process.argv.slice(2),
  ];
  code = await new Promise<number>((resolve) => {
    const child = spawn(process.execPath, args, {
      cwd: e2eDir,
      env: {
        ...process.env,
        E2E_BASE_URL: base,
        TMPDIR: runDir,
        E2E_MAIL_DIR: join(runDir, "mail"),
        E2E_ARTIFACTS: join(runDir, "artifacts"),
      },
      stdio: "inherit",
    });
    child.on("exit", (c) => {
      resolve(c ?? 1);
    });
  });
} catch (error) {
  process.stderr.write(
    `e2e-browser failed: ${error instanceof Error ? error.message : "unknown"}\n`,
  );
} finally {
  server.kill("SIGTERM");
  await db.drop().catch(() => undefined);
  await cluster.stop().catch(() => undefined);
}
process.exit(code);
