import { readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const dir = join(dirname(fileURLToPath(import.meta.url)), "../app/fonts");

function group(prefixes: string[]): { count: number; bytes: number } {
  const files = readdirSync(dir).filter(
    (name) => name.endsWith(".woff2") && prefixes.some((p) => name.startsWith(p)),
  );
  return {
    count: files.length,
    bytes: files.reduce((sum, name) => sum + statSync(join(dir, name)).size, 0),
  };
}

describe("self-hosted fonts", () => {
  it("keeps the first view to two subset files under 120 KB", () => {
    const plex = group(["ibm-plex"]);
    expect(plex.count).toBe(2);
    expect(plex.bytes).toBeLessThan(120 * 1024);
  });

  it("keeps the v4 pair (Plus Jakarta Latin, Readex Pro Arabic) to two files under 120 KB", () => {
    const prism = group(["plus-jakarta-sans", "readex-pro"]);
    expect(prism.count).toBe(2);
    expect(prism.bytes).toBeLessThan(120 * 1024);
  });

  it("ships the OFL license text next to every font family", () => {
    const files = readdirSync(dir);
    for (const name of ["OFL-IBM-Plex.txt", "OFL-Plus-Jakarta-Sans.txt", "OFL-Readex-Pro.txt"]) {
      expect(files).toContain(name);
    }
  });
});
