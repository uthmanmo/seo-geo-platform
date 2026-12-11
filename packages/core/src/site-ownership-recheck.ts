import type { VerificationOutcome } from "./site-verification.ts";

// Dec 10 owner decision: recheck after 90 days or on a lost-proof signal.
const RECHECK_INTERVAL_MS = 90 * 24 * 60 * 60 * 1000;

export interface RecheckInput {
  now: () => Date;
  site: { id: string; status: "pending" | "verified" | "archived"; verifiedAt: Date | null };
  trigger: "periodic" | "proof_signal";
  // The original successful proof, checked for the current site and verification snapshot.
  result?: { siteId: string; verifiedAt: Date; proof: VerificationOutcome };
}

export type RecheckDecision =
  "skip" | "check_proof" | "keep_verified" | "proof_lost" | "inconclusive";

/** Pure classification. A signal prompts a check but never changes ownership by itself. */
export function decideOwnershipRecheck({
  now,
  site,
  trigger,
  result,
}: RecheckInput): RecheckDecision {
  if (site.status !== "verified") return "skip";
  const verified = site.verifiedAt?.getTime() ?? NaN;
  const current = now().getTime();
  if (!Number.isFinite(verified) || !Number.isFinite(current) || current < verified) {
    return "inconclusive";
  }
  if (trigger === "periodic" && current - verified < RECHECK_INTERVAL_MS) return "skip";
  if (site.id !== result?.siteId || verified !== result.verifiedAt.getTime()) {
    return "check_proof";
  }
  if (result.proof.ok) return "keep_verified";
  return result.proof.code === "not_found" || result.proof.code === "mismatch"
    ? "proof_lost"
    : "inconclusive";
}
