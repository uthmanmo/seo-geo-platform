interface ErasureReviewInput {
  /** Actor and evidence come from an already authenticated server context, not submitted data. */
  actor: { accountId: string; recentlyConfirmed: boolean } | null;
  requestedAccountId: string;
  existing?: { accountId: string; reviewId: string };
}

export type ErasureReviewPlan =
  | { action: "deny" }
  | { action: "reuse_review"; reviewId: string }
  | { action: "propose_review_only" };

/** Decides review intake only. It cannot create a request, modify any account or erase data. */
export function planErasureReview({
  actor,
  requestedAccountId,
  existing,
}: ErasureReviewInput): ErasureReviewPlan {
  if (!actor?.recentlyConfirmed || !actor.accountId || actor.accountId !== requestedAccountId) {
    return { action: "deny" };
  }
  if (existing === undefined) return { action: "propose_review_only" };
  if (existing.accountId !== actor.accountId || !existing.reviewId) return { action: "deny" };
  return { action: "reuse_review", reviewId: existing.reviewId };
}
