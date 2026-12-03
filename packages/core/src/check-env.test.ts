import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseEnv } from "./env.js";

const pkgDir = resolve(import.meta.dirname, "..");
const repoRoot = resolve(pkgDir, "../..");

function run(env: Record<string, string>) {
  return spawnSync("pnpm", ["exec", "tsx", "src/check-env.ts"], {
    cwd: pkgDir,
    env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", ...env },
    encoding: "utf8",
    timeout: 60_000,
  });
}

function readExample(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of readFileSync(resolve(repoRoot, ".env.example"), "utf8").split("\n")) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line);
    if (m?.[1] !== undefined) out[m[1]] = m[2] ?? "";
  }
  return out;
}

describe("check-env (app boot guard)", () => {
  it("exits non-zero with variable names only when the environment is bad", () => {
    const r = run({ DATABASE_URL: "definitely-not-a-url-12345" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("DATABASE_URL");
    expect(r.stderr).not.toContain("definitely-not-a-url-12345");
  });

  it("exits 0 for a valid environment", () => {
    const r = run(readExample());
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("env ok");
  });
});

describe(".env.example", () => {
  it("is valid as written and holds only development placeholders", () => {
    const example = readExample();
    expect(() => parseEnv(example)).not.toThrow();
    expect(example.AUTH_SECRET).toMatch(/dev-only/);
  });
});
