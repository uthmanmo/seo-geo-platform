const required = [
  ["owner_access", "hosting_boundary"],
  ["signed_out_denial", "hosting_boundary"],
  ["database_readiness", "application"],
  ["signed_in_path", "application"],
] as const;

type Check = (typeof required)[number][0];

interface Candidate {
  buildRef: string;
  environmentRef: string;
}

interface Receipt extends Candidate {
  check: string;
  source: string;
  outcome: string;
}

type Review = { kind: "complete_for_review" } | { kind: "incomplete"; unverified: Check[] };

/** Synthetic completeness check only; input does not authenticate a receipt or authorize action. */
export function reviewPreviewEvidenceFixture(
  candidate: Candidate,
  receipts: readonly Receipt[],
): Review {
  const unverified: Check[] = [];
  for (const [check, source] of required) {
    const matching = receipts.filter(
      (receipt) =>
        receipt.check === check &&
        receipt.source === source &&
        receipt.buildRef === candidate.buildRef &&
        receipt.environmentRef === candidate.environmentRef,
    );
    if (
      !candidate.buildRef.trim() ||
      !candidate.environmentRef.trim() ||
      matching.length !== 1 ||
      matching[0]?.outcome !== "passed"
    ) {
      unverified.push(check);
    }
  }
  return unverified.length === 0
    ? { kind: "complete_for_review" }
    : { kind: "incomplete", unverified };
}
