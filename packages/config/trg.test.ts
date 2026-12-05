import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseTrgConfig, readTrgConfig } from "./trg";

describe("trg config", () => {
  it("loads the defaults and they are provisional, assistant proposals, notify only", () => {
    const c = readTrgConfig();
    expect(c.provisional).toBe(true);
    expect(c.setBy).toBe("assistant_proposal");
    expect(c.notifyOnly).toBe(true);
    expect(Object.keys(c.triggers)).toHaveLength(5);
    expect(c.label).toMatch(/PROVISIONAL/);
  });

  it("has no numeric literals in the module except 0 and 1", () => {
    const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "trg.ts"), "utf8");
    expect(source.replace(/\\d/g, "")).not.toMatch(/[2-9]|\d\d/);
  });

  it("refuses a config that could switch or spend, or claims an assistant value is final", () => {
    const base = JSON.parse(
      readFileSync(join(dirname(fileURLToPath(import.meta.url)), "trg.defaults.json"), "utf8"),
    ) as Record<string, unknown>;
    expect(() => parseTrgConfig({ ...base, notifyOnly: false })).toThrow(/notifyOnly/);
    expect(() => parseTrgConfig({ ...base, provisional: false })).toThrow(/owner/);
    expect(parseTrgConfig({ ...base, provisional: false, setBy: "owner" }).setBy).toBe("owner");
  });

  it("refuses missing, unknown, negative or malformed triggers", () => {
    const base = JSON.parse(
      readFileSync(join(dirname(fileURLToPath(import.meta.url)), "trg.defaults.json"), "utf8"),
    ) as { triggers: Record<string, unknown> };
    const rest = Object.fromEntries(Object.entries(base.triggers).filter(([k]) => k !== "TRG-MRR"));
    expect(() => parseTrgConfig({ ...base, triggers: rest })).toThrow(/TRG-MRR/);
    expect(() =>
      parseTrgConfig({
        ...base,
        triggers: { ...base.triggers, "TRG-X": { threshold: 1, unit: "x", meaning: "m" } },
      }),
    ).toThrow(/unknown/);
    expect(() =>
      parseTrgConfig({
        ...base,
        triggers: { ...base.triggers, "TRG-MRR": { threshold: -1, unit: "x", meaning: "m" } },
      }),
    ).toThrow(/threshold/);
    expect(() =>
      parseTrgConfig({
        ...base,
        triggers: {
          ...base.triggers,
          "TRG-USAGE": { threshold: 1, unit: "x", meaning: "m", sustainedDays: 0 },
        },
      }),
    ).toThrow(/sustainedDays/);
    expect(() => parseTrgConfig(null)).toThrow(/object/);
  });
});
