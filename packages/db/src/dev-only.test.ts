import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = fileURLToPath(new URL(".", import.meta.url));
const root = join(here, "..", "..", "..");

function listTs(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === "dist" || e.name === ".turbo") continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...listTs(p));
    else if (/\.(ts|tsx|mjs|js)$/.test(e.name)) out.push(p);
  }
  return out;
}

describe("embedded-postgres is a development convenience only", () => {
  it("is declared only in devDependencies of packages/db", () => {
    const pkgs = ["package.json", "packages/db/package.json", "packages/core/package.json"]
      .concat(["packages/providers/package.json", "apps/web/package.json"])
      .map((f) => JSON.parse(readFileSync(join(root, f), "utf8")) as Record<string, unknown>);
    const files = [
      "package.json",
      "packages/db/package.json",
      "packages/core/package.json",
      "packages/providers/package.json",
      "apps/web/package.json",
    ];
    pkgs.forEach((p, i) => {
      const deps = {
        ...(p.dependencies as object | undefined),
        ...(p.peerDependencies as object | undefined),
        ...(p.optionalDependencies as object | undefined),
      };
      expect(Object.keys(deps), files[i]).not.toContain("embedded-postgres");
    });
    const db = pkgs[1]?.devDependencies as Record<string, string>;
    expect(db["embedded-postgres"]).toBe("18.6.0-beta.19");
  });

  it("is imported only by packages/db/src/embedded.ts", () => {
    const importers = [join(root, "apps"), join(root, "packages")]
      .flatMap(listTs)
      .filter((f) => !f.endsWith("dev-only.test.ts"))
      .filter((f) =>
        /from\s+["']embedded-postgres|import\(\s*["']embedded-postgres|require\(\s*["']embedded-postgres/.test(
          readFileSync(f, "utf8"),
        ),
      )
      .map((f) => f.slice(root.length + 1));
    expect(importers).toEqual(["packages/db/src/embedded.ts"]);
  });

  it("the package entry point does not re-export the embedded module", () => {
    const index = readFileSync(join(here, "index.ts"), "utf8");
    expect(index).not.toMatch(/from\s+["']\.\/embedded/);
  });
});
