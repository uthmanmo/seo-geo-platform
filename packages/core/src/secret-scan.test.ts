import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("../../../scripts/secret-scan.mjs", import.meta.url));

// Secret-like values are built at run time so that no secret-like string exists in this file.
const fakeGithubToken = "gh" + "p_" + "A1b2".repeat(9);
const fakeAssignment = ["pass", "word"].join("") + ' = "' + "Zx9".repeat(8) + '"';

function diffOf(file: string, lines: string[]): string {
  const body = lines.map((l) => "+" + l).join("\n");
  return [
    "commit abcdef123456",
    `+++ b/${file}`,
    `@@ -0,0 +1,${String(lines.length)} @@`,
    body,
    "",
  ].join("\n");
}

function scan(diff: string) {
  const r = spawnSync("node", [script, "--stdin"], { input: diff, encoding: "utf8" });
  return { code: r.status, out: r.stdout + r.stderr };
}

describe("secret-scan marker", () => {
  it("catches an unmarked secret-like line", () => {
    const r = scan(diffOf("a.ts", [`const t = "${fakeGithubToken}";`]));
    expect(r.code).toBe(1);
    expect(r.out).toContain("github-token");
    expect(r.out).not.toContain(fakeGithubToken);
  });

  it("the marker skips only its own line: another secret-like line in the same file is still caught", () => {
    const r = scan(
      diffOf("a.ts", [
        `const a = "${fakeGithubToken}"; // secret-scan:allow fixture`,
        "const b = 1;",
        `const c = "${fakeGithubToken}";`,
      ]),
    );
    expect(r.code).toBe(1);
    expect(r.out).toContain("a.ts:3 github-token");
    expect(r.out).not.toContain("a.ts:1 ");
  });

  it("a marker in a comment on another line does not protect the next line", () => {
    const r = scan(diffOf("a.ts", ["// secret-scan:allow", `x = "${fakeGithubToken}"`]));
    expect(r.code).toBe(1);
  });

  it("a marker in one file does not silence another file", () => {
    const diff =
      diffOf("a.ts", [`v = "${fakeGithubToken}" // secret-scan:allow`]) +
      diffOf("b.ts", [fakeAssignment]);
    const r = scan(diff);
    expect(r.code).toBe(1);
    expect(r.out).toContain("b.ts:1 generic-secret-assignment");
  });

  it("a marker only in removed or context lines does not silence anything", () => {
    const diff = diffOf("a.ts", [`v = "${fakeGithubToken}"`]) + "-old // secret-scan:allow\n";
    expect(scan(diff).code).toBe(1);
  });

  it("passes a clean diff", () => {
    expect(scan(diffOf("a.ts", ["const ok = 1;"])).code).toBe(0);
  });

  it("has no switch that turns the scan off", () => {
    const r = spawnSync("node", [script, "--stdin"], {
      input: diffOf("a.ts", [`v = "${fakeGithubToken}"`]),
      encoding: "utf8",
      env: {
        ...process.env,
        SECRET_SCAN_ALLOW: "1",
        SECRET_SCAN_DISABLE: "1",
        SKIP: "secret-scan",
      },
    });
    expect(r.status).toBe(1);
  });
});
