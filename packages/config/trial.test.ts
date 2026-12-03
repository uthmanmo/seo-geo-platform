import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { readTrialConfig, trialCreditLabel } from "./trial";

describe("trial config", () => {
  it("has no numeric literals in the module and does not compute a balance", () => {
    const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "trial.ts"), "utf8");
    expect(source).not.toMatch(/\d/);
    const config = readTrialConfig({});
    expect(config.lengthDays).toBe(7);
    expect(config.includedCredits).toBe("derived");
    expect(config.limits.sites).toBe(1);
    expect(readTrialConfig({ TRIAL_LENGTH_DAYS: "9" }).lengthDays).toBe(9);
    expect(trialCreditLabel("12")).toBe("12");
    const label = source.slice(source.indexOf("function trialCreditLabel"));
    expect(label).not.toMatch(/apiLabel\s*[+\-*/]/);
  });

  it("rejects a non-numeric override", () => {
    expect(() => readTrialConfig({ TRIAL_LENGTH_DAYS: "seven" })).toThrow(/invalid/);
  });
});
