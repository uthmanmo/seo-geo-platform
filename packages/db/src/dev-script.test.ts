import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";

const pkgDir = resolve(import.meta.dirname, "..");

describe("pnpm db:dev", () => {
  it("starts embedded postgres, prints a connection string, and stops on SIGINT", async () => {
    const dir = await mkdtemp(join(tmpdir(), "pg-devscript-"));
    const child = spawn(process.execPath, ["--import", "tsx", "src/dev.ts"], {
      cwd: pkgDir,
      env: {
        PATH: process.env.PATH ?? "",
        HOME: process.env.HOME ?? "",
        DB_DEV_DATA_DIR: join(dir, "data"),
        DB_DEV_PORT: "0",
      },
    });
    let out = "";
    const url = await new Promise<string>((res, rej) => {
      const t = setTimeout(() => {
        rej(new Error("db:dev did not become ready: " + out));
      }, 80_000);
      child.stdout.on("data", (d: Buffer) => {
        out += d.toString();
        const m = /DATABASE_URL=(\S+)/.exec(out);
        if (m?.[1] !== undefined) {
          clearTimeout(t);
          res(m[1]);
        }
      });
      child.on("exit", (code) => {
        rej(new Error(`db:dev exited early (${String(code)}): ${out}`));
      });
    });
    const c = new pg.Client({ connectionString: url });
    await c.connect();
    expect((await c.query("select 1 as ok")).rows[0]).toEqual({ ok: 1 });
    await c.end();
    const exited = new Promise<number | null>((res) =>
      child.on("exit", (code) => {
        res(code);
      }),
    );
    child.kill("SIGINT");
    expect(await exited).toBe(0);
    await rm(dir, { recursive: true, force: true });
  }, 120_000);
});
