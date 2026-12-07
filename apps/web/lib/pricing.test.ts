import { describe, expect, it } from "vitest";
import { formatUsd, MONTHLY_USD, PAID_PLANS, PRICE_GROUPS } from "./pricing";

describe("pricing config", () => {
  it("matches the owner's table exactly", () => {
    expect(MONTHLY_USD).toEqual({
      us: { basic: 29, pro: 79, agency: 199 },
      eu: { basic: 25, pro: 69, agency: 179 },
      sa: { basic: 19, pro: 49, agency: 129 },
      eg: { basic: 9, pro: 25, agency: 69 },
    });
  });

  it("every group has every plan and prices rise with the plan", () => {
    for (const group of PRICE_GROUPS) {
      const [a, b, c] = PAID_PLANS.map((plan) => MONTHLY_USD[group][plan]);
      expect(a).toBeLessThan(b ?? 0);
      expect(b).toBeLessThan(c ?? 0);
    }
  });

  it("formats whole dollars with Latin digits", () => {
    expect(formatUsd(29)).toBe("$29");
    expect(formatUsd(199)).toBe("$199");
  });
});
