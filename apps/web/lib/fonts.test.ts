import { readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

describe("self-hosted fonts", () => {
  it("keeps the first view to two subset files under 120 KB", () => {
    const dir = join(dirname(fileURLToPath(import.meta.url)), "../app/fonts");
    const files = readdirSync(dir).filter((name) => name.endsWith(".woff2"));
    expect(files).toHaveLength(2);
    const total = files.reduce((sum, name) => sum + statSync(join(dir, name)).size, 0);
    expect(total).toBeLessThan(120 * 1024);
  });
});
