import { describe, expect, it } from "vitest";
import { evaluateGeoBinaryLabels } from "./geo-binary-evaluation.fixture.ts";

describe("offline GEO binary evaluation arithmetic", () => {
  it("counts each decision and yields hand-checked precision, recall and F1", () => {
    expect(
      evaluateGeoBinaryLabels([
        { expected: true, observed: true },
        { expected: true, observed: true },
        { expected: true, observed: false },
        { expected: false, observed: true },
        { expected: false, observed: true },
        { expected: false, observed: false },
      ]),
    ).toEqual({
      evaluated: 6,
      skipped: 0,
      truePositive: 2,
      falsePositive: 2,
      falseNegative: 1,
      trueNegative: 1,
      precision: 0.5,
      recall: 2 / 3,
      f1: 4 / 7,
    });
  });

  it("keeps undefined denominators null rather than claiming measured zero", () => {
    expect(evaluateGeoBinaryLabels([])).toMatchObject({
      evaluated: 0,
      precision: null,
      recall: null,
      f1: null,
    });
    expect(evaluateGeoBinaryLabels([{ expected: false, observed: true }])).toMatchObject({
      precision: 0,
      recall: null,
      f1: 0,
    });
    expect(evaluateGeoBinaryLabels([{ expected: true, observed: false }])).toMatchObject({
      precision: null,
      recall: 0,
      f1: 0,
    });
    expect(evaluateGeoBinaryLabels([{ expected: false, observed: false }])).toMatchObject({
      precision: null,
      recall: null,
      f1: null,
    });
  });

  it("counts missing labels or observations separately instead of treating either as false", () => {
    expect(
      evaluateGeoBinaryLabels([
        { expected: null, observed: true },
        { expected: false, observed: null },
        { expected: true, observed: true },
      ]),
    ).toMatchObject({
      evaluated: 1,
      skipped: 2,
      truePositive: 1,
      falsePositive: 0,
      falseNegative: 0,
      trueNegative: 0,
      precision: 1,
      recall: 1,
      f1: 1,
    });
  });
});
