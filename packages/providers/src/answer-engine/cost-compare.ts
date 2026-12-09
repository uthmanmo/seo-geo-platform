// ADR-016 slice A: compares real (measured) cost per sample with the assumed cost the profit guard uses.
// Pure. The rows come from the cost log. A class with no measured rows is reported as "no data", never as 0.
import type { CostClass } from "./types.ts";

export interface CostRow {
  costClass: CostClass;
  samplesReturned: number;
  measuredUsd: number | null;
}

export interface CostComparison {
  costClass: CostClass;
  samples: number;
  /** Measured USD per sample, or null when there is no measured data. */
  measuredPerSampleUsd: number | null;
  assumedPerSampleUsd: number;
  /** True when measured cost is above the assumption: the profit guard numbers are too optimistic. */
  overAssumption: boolean | null;
}

export function compareMeasuredToAssumed(
  rows: readonly CostRow[],
  assumed: Readonly<Record<CostClass, number>>,
): CostComparison[] {
  return (["standard", "premium"] as const).map((costClass) => {
    let usd = 0;
    let samples = 0;
    for (const r of rows) {
      if (r.costClass !== costClass || r.measuredUsd === null || r.samplesReturned < 1) continue;
      usd += r.measuredUsd;
      samples += r.samplesReturned;
    }
    const per = samples === 0 ? null : usd / samples;
    return {
      costClass,
      samples,
      measuredPerSampleUsd: per,
      assumedPerSampleUsd: assumed[costClass],
      overAssumption: per === null ? null : per > assumed[costClass],
    };
  });
}
