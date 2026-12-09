import { describe, expect, it } from "vitest";
import { AiQuotaError, weekOf } from "./ai-quota.ts";
import { creditsForSamples } from "./ai-check.ts";

describe("weekOf", () => {
  it("gives the ISO week and the month of that week's Monday", () => {
    expect(weekOf(new Date("2026-12-09T10:00:00Z"))).toEqual({
      week: "2026-W50",
      period: "2026-12",
    });
    // Monday and Sunday of the same week
    expect(weekOf(new Date("2026-12-07T00:00:00Z")).week).toBe("2026-W50");
    expect(weekOf(new Date("2026-12-13T23:59:59Z")).week).toBe("2026-W50");
    expect(weekOf(new Date("2026-12-14T00:00:00Z")).week).toBe("2026-W51");
  });
  it("handles the year boundary: a week that starts in December stays in December", () => {
    expect(weekOf(new Date("2027-01-01T12:00:00Z"))).toEqual({
      week: "2026-W53",
      period: "2026-12",
    });
    expect(weekOf(new Date("2027-01-04T00:00:00Z"))).toEqual({
      week: "2027-W01",
      period: "2027-01",
    });
  });
  it("rejects an invalid date", () => {
    expect(() => weekOf(new Date("nope"))).toThrow(AiQuotaError);
  });
});

describe("creditsForSamples", () => {
  it("charges full when all samples came back, proportional (rounded up) when some did, 0 when none", () => {
    expect(creditsForSamples(10, 3, 3)).toBe(10);
    expect(creditsForSamples(10, 3, 2)).toBe(7);
    expect(creditsForSamples(10, 3, 1)).toBe(4);
    expect(creditsForSamples(15, 3, 1)).toBe(5);
    expect(creditsForSamples(10, 3, 0)).toBe(0);
  });
  it("rejects impossible inputs", () => {
    expect(() => creditsForSamples(10, 3, 4)).toThrow(RangeError);
    expect(() => creditsForSamples(10, 3, -1)).toThrow(RangeError);
    expect(() => creditsForSamples(0, 3, 1)).toThrow(RangeError);
  });
});
