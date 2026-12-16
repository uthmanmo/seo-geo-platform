interface ErasureEvidence {
  readonly scope: string;
  readonly revision: string;
  readonly complete: boolean;
  readonly erased: readonly string[];
}

interface RestoreReviewInput {
  readonly candidate: { readonly scope: string; readonly records: readonly string[] };
  // An independently supplied reference; never taken from the candidate archive.
  readonly current: { readonly scope: string; readonly revision: string };
  readonly evidence?: ErasureEvidence;
}

type RestoreReview =
  | { state: "withhold"; reason: "unverified_evidence" | "erased_record_present" }
  | { state: "review_only" };

/** Unmounted fixture: no restore authority, mutation, clock, storage or retention policy. */
export function reviewSyntheticRestore({
  candidate,
  current,
  evidence,
}: RestoreReviewInput): RestoreReview {
  if (
    !evidence?.complete ||
    !current.scope ||
    !current.revision ||
    candidate.scope !== current.scope ||
    evidence.scope !== current.scope ||
    evidence.revision !== current.revision
  ) {
    return { state: "withhold", reason: "unverified_evidence" };
  }
  const erased = new Set(evidence.erased);
  if (candidate.records.some((key) => erased.has(key))) {
    return { state: "withhold", reason: "erased_record_present" };
  }
  return { state: "review_only" };
}
