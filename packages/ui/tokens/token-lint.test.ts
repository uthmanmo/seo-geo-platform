import { execFileSync } from "node:child_process";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const script = join(root, "scripts/token-lint.mjs");

describe("token lint", () => {
  it("rejects a raw hex and a raw z-index", async () => {
    const dir = await mkdtemp(join(tmpdir(), "token-lint-"));
    await writeFile(join(dir, "bad.css"), ".a { color: #fff; z-index: 3; }\n");
    expect(() =>
      execFileSync(process.execPath, [script, dir], { cwd: root, stdio: "pipe" }),
    ).toThrow();
  });

  it("allows token references", async () => {
    const dir = await mkdtemp(join(tmpdir(), "token-lint-"));
    await writeFile(join(dir, "ok.css"), ".a { color: var(--ink); z-index: var(--z-modal); }\n");
    const output = execFileSync(process.execPath, [script, dir], { cwd: root, encoding: "utf8" });
    expect(output).toContain("token-lint: no raw hex or z-index");
  });
});
