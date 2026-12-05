import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  DENIED_PACKAGES,
  deniedImports,
  importSpecifiers,
  isDeniedSpecifier,
} from "./sdk-import-rule.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const SKIP = new Set(["node_modules", ".next", ".turbo", ".git", "dist", "coverage"]);
const ALLOWED_DIR = join("packages", "providers", "src");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const full = join(dir, name);
    const s = statSync(full);
    if (s.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

describe("the rule (scanner)", () => {
  it("finds import, side-effect import, dynamic import and require forms", () => {
    const src = [
      'import OpenAI from "openai";',
      'import { x } from "@anthropic-ai/sdk/resources";',
      'import "googleapis";',
      'const m = await import("@google/genai");',
      'const a = require("@aws-sdk/client-s3");',
      'import ok from "zod";',
    ].join("\n");
    expect(importSpecifiers(src)).toHaveLength(6);
    expect(deniedImports(src)).toEqual([
      "openai",
      "@anthropic-ai/sdk/resources",
      "googleapis",
      "@google/genai",
      "@aws-sdk/client-s3",
    ]);
  });
  it("matches a package and its subpaths, and a scope, but not look-alike names", () => {
    expect(isDeniedSpecifier("openai/helpers")).toBe(true);
    expect(isDeniedSpecifier("@aws-sdk/client-s3")).toBe(true);
    expect(isDeniedSpecifier("openai-lookalike")).toBe(false);
    expect(isDeniedSpecifier("@aws-sdk-fake/x")).toBe(false);
    expect(isDeniedSpecifier("zod")).toBe(false);
  });
  it("a custom list is respected", () => {
    expect(deniedImports('import x from "some-sdk";', ["some-sdk"])).toEqual(["some-sdk"]);
  });
});

describe("the repository", () => {
  it("no source file outside packages/providers/src imports a provider SDK", () => {
    const bad: string[] = [];
    for (const dir of ["apps", "packages", "scripts"]) {
      for (const file of walk(join(root, dir))) {
        if (!/\.(ts|tsx|mts|cts|js|mjs|cjs)$/.test(file)) continue;
        const rel = relative(root, file);
        if (rel === join(ALLOWED_DIR, "sdk-import-rule.test.ts")) continue;
        if (rel.startsWith(ALLOWED_DIR + sep)) continue;
        for (const d of deniedImports(readFileSync(file, "utf8"))) bad.push(`${rel}: ${d}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("no package.json outside packages/providers lists a provider SDK as a dependency", () => {
    const bad: string[] = [];
    const files = [join(root, "package.json")];
    for (const dir of ["apps", "packages"]) {
      for (const name of readdirSync(join(root, dir))) {
        const p = join(root, dir, name, "package.json");
        try {
          statSync(p);
          files.push(p);
        } catch {
          /* no package.json here */
        }
      }
    }
    for (const file of files) {
      if (relative(root, file) === join("packages", "providers", "package.json")) continue;
      const json = JSON.parse(readFileSync(file, "utf8")) as Record<
        string,
        Record<string, string> | undefined
      >;
      for (const group of [
        "dependencies",
        "devDependencies",
        "optionalDependencies",
        "peerDependencies",
      ]) {
        for (const dep of Object.keys(json[group] ?? {})) {
          if (isDeniedSpecifier(dep)) bad.push(`${relative(root, file)}: ${dep}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it("the denied list is not empty", () => {
    expect(DENIED_PACKAGES.length).toBeGreaterThan(0);
  });
});
