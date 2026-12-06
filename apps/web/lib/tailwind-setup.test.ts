import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const file = join(here, "..", "app", "tailwind.css");

describe("tailwind v4 setup", () => {
  it("emits prism utilities from tokens, logical spacing, and no preflight reset", async () => {
    const compiled = await compile(readFileSync(file, "utf8"), {
      base: dirname(file),
      loadStylesheet: (id: string, base: string) => {
        const path = id.startsWith("tailwindcss/") ? require.resolve(id) : join(base, id);
        return Promise.resolve({
          path,
          base: dirname(path),
          content: readFileSync(path, "utf8"),
        });
      },
    });
    const css = compiled.build(["bg-prism-accent", "rounded-prism-card", "ms-4", "font-prism"]);
    expect(css).toContain("var(--prism-accent)");
    expect(css).toContain("var(--prism-radius-card)");
    expect(css).toContain("margin-inline-start");
    expect(css).toContain("var(--font-jakarta)");
    expect(css).not.toContain("box-sizing: border-box");
  });
});
