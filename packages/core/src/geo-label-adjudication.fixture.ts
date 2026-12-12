interface CaseScope {
  datasetRevision: string;
  caseId: string;
}

interface Label extends CaseScope {
  reviewerId: string;
  mentioned: boolean;
}

type Resolution =
  | { status: "invalid_evidence" | "needs_adjudication" }
  | {
      status: "synthetic_resolved";
      mentioned: boolean;
      basis: "agreement" | "adjudication";
      headlineEligible: false;
    };

/** Synthetic workflow mechanics only; IDs do not attest to human identity or independence. */
export function resolveSyntheticMentionLabelFixture(
  input: CaseScope & { labels: readonly Label[]; adjudication?: Label },
): Resolution {
  const validLabel = (label: Label) =>
    label.datasetRevision === input.datasetRevision &&
    label.caseId === input.caseId &&
    label.reviewerId.length > 0 &&
    label.reviewerId.trim() === label.reviewerId &&
    typeof label.mentioned === "boolean";
  const [first, second] = input.labels;
  if (
    !input.datasetRevision.trim() ||
    !input.caseId.trim() ||
    input.labels.length !== 2 ||
    first === undefined ||
    second === undefined ||
    !validLabel(first) ||
    !validLabel(second) ||
    first.reviewerId === second.reviewerId
  ) {
    return { status: "invalid_evidence" };
  }
  const referee = input.adjudication;
  if (first.mentioned === second.mentioned) {
    return referee === undefined
      ? {
          status: "synthetic_resolved",
          mentioned: first.mentioned,
          basis: "agreement",
          headlineEligible: false,
        }
      : { status: "invalid_evidence" };
  }
  if (referee === undefined) return { status: "needs_adjudication" };
  if (
    !validLabel(referee) ||
    referee.reviewerId === first.reviewerId ||
    referee.reviewerId === second.reviewerId
  ) {
    return { status: "invalid_evidence" };
  }
  return {
    status: "synthetic_resolved",
    mentioned: referee.mentioned,
    basis: "adjudication",
    headlineEligible: false,
  };
}
