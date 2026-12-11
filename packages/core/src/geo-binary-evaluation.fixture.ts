interface BinaryPair {
  expected: boolean | null;
  observed: boolean | null;
}

interface BinaryEvaluation {
  evaluated: number;
  skipped: number;
  truePositive: number;
  falsePositive: number;
  falseNegative: number;
  trueNegative: number;
  precision: number | null;
  recall: number | null;
  f1: number | null;
}

function divide(count: number, population: number): number | null {
  return population === 0 ? null : count / population;
}

/** Offline counting only. No answer text, real labels, provider, thresholds, or release judgment. */
export function evaluateGeoBinaryLabels(pairs: readonly BinaryPair[]): BinaryEvaluation {
  let skipped = 0;
  let truePositive = 0;
  let falsePositive = 0;
  let falseNegative = 0;
  let trueNegative = 0;
  for (const { expected, observed } of pairs) {
    if (expected === null || observed === null) skipped++;
    else if (expected && observed) truePositive++;
    else if (observed) falsePositive++;
    else if (expected) falseNegative++;
    else trueNegative++;
  }
  return {
    evaluated: pairs.length - skipped,
    skipped,
    truePositive,
    falsePositive,
    falseNegative,
    trueNegative,
    precision: divide(truePositive, truePositive + falsePositive),
    recall: divide(truePositive, truePositive + falseNegative),
    f1: divide(2 * truePositive, 2 * truePositive + falsePositive + falseNegative),
  };
}
