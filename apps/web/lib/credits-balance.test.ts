import { describe, expect, it } from "vitest";
import { readBalanceLabel } from "./credits-balance";

describe("readBalanceLabel", () => {
  it("formats the ledger balance for the locale and passes only the workspace id", async () => {
    const asked: string[] = [];
    const read = (id: string) => {
      asked.push(id);
      return Promise.resolve(12500);
    };
    expect(await readBalanceLabel("w1", "en", read)).toEqual({ balanceLabel: "12,500" });
    expect(asked).toEqual(["w1"]);
    const ar = await readBalanceLabel("w1", "ar", read, "arab");
    expect(ar?.balanceLabel).toMatch(/[٠-٩]/);
  });
  it("returns null for a failed read or an impossible balance, never a made-up number", async () => {
    expect(await readBalanceLabel("w1", "en", () => Promise.reject(new Error("db")))).toBeNull();
    expect(await readBalanceLabel("w1", "en", () => Promise.resolve(-5))).toBeNull();
    expect(await readBalanceLabel("w1", "en", () => Promise.resolve(1.5))).toBeNull();
  });
});
