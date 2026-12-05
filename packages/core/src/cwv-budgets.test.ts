import { describe, expect, it } from "vitest";
import { CWV_BUDGETS, checkCwv } from "./cwv-budgets.js";

describe("CWV budgets", () => {
  it("hold the published good thresholds", () => {
    expect(CWV_BUDGETS.lcp_ms.good).toBe(2500);
    expect(CWV_BUDGETS.inp_ms.good).toBe(200);
    expect(CWV_BUDGETS.cls.good).toBe(0.1);
  });
  it("the limit itself is good, just over is not", () => {
    const f = checkCwv([
      { metric: "lcp_ms", value: 2500, source: "lab" },
      { metric: "lcp_ms", value: 2501, source: "lab" },
      { metric: "inp_ms", value: 200, source: "lab" },
      { metric: "inp_ms", value: 201, source: "lab" },
      { metric: "cls", value: 0.1, source: "lab" },
      { metric: "cls", value: 0.11, source: "lab" },
    ]);
    expect(f.map((x) => x.verdict)).toEqual([
      "good",
      "over_budget",
      "good",
      "over_budget",
      "good",
      "over_budget",
    ]);
  });
  it("rejects bad values and field samples not at the 75th percentile", () => {
    const f = checkCwv([
      { metric: "lcp_ms", value: -1, source: "lab" },
      { metric: "lcp_ms", value: Number.NaN, source: "lab" },
      { metric: "lcp_ms", value: Number.POSITIVE_INFINITY, source: "lab" },
      { metric: "lcp_ms", value: 1000, source: "field", percentile: 50 },
      { metric: "lcp_ms", value: 1000, source: "field" },
      { metric: "lcp_ms", value: 1000, source: "field", percentile: 75 },
    ]);
    expect(f.map((x) => x.verdict)).toEqual([
      "invalid",
      "invalid",
      "invalid",
      "not_comparable",
      "not_comparable",
      "good",
    ]);
  });
  it("keeps the source on every finding", () => {
    expect(checkCwv([{ metric: "cls", value: 0.5, source: "lab" }])[0]).toMatchObject({
      source: "lab",
      budget: 0.1,
    });
  });
});
