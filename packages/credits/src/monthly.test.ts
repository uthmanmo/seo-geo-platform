import { describe, expect, it } from "vitest";
import { expireMonthlyCredits, grantMonthlyCredits, readPlanAllowances } from "./monthly.ts";
import type { Ledger } from "./ledger.ts";

const fake = (): { ledger: Ledger; calls: { amount: number; key: string }[] } => {
  const seen = new Set<string>();
  const calls: { amount: number; key: string }[] = [];
  const ledger = {
    grant: (_w: string, i: { amount: number; key: string }) => {
      calls.push(i);
      const replay = seen.has(i.key);
      seen.add(i.key);
      return Promise.resolve({ replay });
    },
  } as unknown as Ledger;
  return { ledger, calls };
};
const base = { workspaceId: "w", plan: "pro", period: "2026-12", actorUserId: "u" };

describe("monthly credits", () => {
  it("reads allowances from env and rejects bad values", () => {
    expect(readPlanAllowances({ CREDITS_MONTHLY_PRO: "50", OTHER: "x" })).toEqual({ pro: 50 });
    expect(() => readPlanAllowances({ CREDITS_MONTHLY_PRO: "-5" })).toThrow();
    expect(() => readPlanAllowances({ CREDITS_MONTHLY_PRO: "0" })).toThrow();
    expect(() => readPlanAllowances({ CREDITS_MONTHLY_PRO: "1e3" })).toThrow();
  });
  it("grants once per period", async () => {
    const { ledger, calls } = fake();
    const allowances = { pro: 50 };
    expect(await grantMonthlyCredits(ledger, { ...base, allowances })).toEqual({ granted: 50 });
    expect(await grantMonthlyCredits(ledger, { ...base, allowances })).toEqual({ granted: 0 });
    expect(calls[0]?.key).toBe("monthly:2026-12:grant");
  });
  it("refuses unknown plan and bad period", async () => {
    const { ledger } = fake();
    await expect(
      grantMonthlyCredits(ledger, { ...base, plan: "x", allowances: {} }),
    ).rejects.toThrow();
    await expect(
      grantMonthlyCredits(ledger, { ...base, period: "2026-13", allowances: { pro: 1 } }),
    ).rejects.toThrow();
  });
});

describe("monthly expiry", () => {
  it("passes the period, reports 0 on a replay, refuses a bad period", async () => {
    const seen: { period: string; actorUserId: string }[] = [];
    const ledger = {
      expirePeriod: (_w: string, i: { period: string; actorUserId: string }) => {
        seen.push(i);
        return Promise.resolve({ replay: seen.length > 1, expired: 30 });
      },
    } as unknown as Ledger;
    const input = { workspaceId: "w", period: "2026-12", actorUserId: "u" };
    expect(await expireMonthlyCredits(ledger, input)).toEqual({ expired: 30 });
    expect(await expireMonthlyCredits(ledger, input)).toEqual({ expired: 0 });
    expect(seen[0]).toEqual({ period: "2026-12", actorUserId: "u" });
    await expect(expireMonthlyCredits(ledger, { ...input, period: "2026-00" })).rejects.toThrow();
  });
});
