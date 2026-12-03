import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { normalizeArabic } from "./normalize";

describe("normalizeArabic", () => {
  it("folds alef variants, alef maqsura, tatweel, and diacritics", () => {
    expect(normalizeArabic("أإآٱا")).toBe("ااااا");
    expect(normalizeArabic("على")).toBe("علي");
    expect(normalizeArabic("كتـــاب")).toBe("كتاب");
    expect(normalizeArabic("مَرْحَبًا")).toBe("مرحبا");
  });

  it("folds ta marbuta only when asked", () => {
    expect(normalizeArabic("مدرسة")).toBe("مدرسة");
    expect(normalizeArabic("مدرسة", { taMarbuta: "ha" })).toBe("مدرسه");
  });

  it("converts Arabic-Indic digits to Latin and back", () => {
    expect(normalizeArabic("٠١٢٣٤٥٦٧٨٩")).toBe("0123456789");
    expect(normalizeArabic("۰۱۲", { digits: "latin" })).toBe("012");
    expect(normalizeArabic("012", { digits: "arab" })).toBe("٠١٢");
    expect(normalizeArabic("سنة ٢٠٢٦")).toBe("سنة 2026");
  });

  it("is idempotent for each option set", () => {
    const samples = ["أَهْلاً بالعالم ـ ١٢٣", "مدرسة على", "Email 5"];
    const options = [
      {},
      { taMarbuta: "ha" as const },
      { digits: "arab" as const },
      { digits: "keep" as const },
    ];
    for (const sample of samples) {
      for (const option of options) {
        const once = normalizeArabic(sample, option);
        expect(normalizeArabic(once, option)).toBe(once);
      }
    }
  });

  it("stays idempotent on arbitrary strings", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 48 }), (value) => {
        const once = normalizeArabic(value);
        return normalizeArabic(once) === once;
      }),
    );
  });

  it("is not imported from render paths", () => {
    const root = join(dirname(fileURLToPath(import.meta.url)), "../../../..");
    const hits: string[] = [];
    const walk = (dir: string): void => {
      let entries: string[];
      try {
        entries = readdirSync(dir);
      } catch {
        return;
      }
      for (const entry of entries) {
        if (entry === "node_modules" || entry === ".next") continue;
        const path = join(dir, entry);
        if (statSync(path).isDirectory()) {
          walk(path);
          continue;
        }
        if (!/\.(tsx|jsx|css)$/.test(entry)) continue;
        if (readFileSync(path, "utf8").includes("normalizeArabic")) hits.push(path);
      }
    };
    walk(join(root, "apps/web"));
    walk(join(root, "packages/ui"));
    expect(hits).toEqual([]);
  });
});
