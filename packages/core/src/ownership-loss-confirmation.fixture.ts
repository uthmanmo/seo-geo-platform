interface ProofBinding {
  workspaceId: string;
  siteId: string;
  verificationId: string;
  verifiedAtMs: number;
}

interface Observation extends ProofBinding {
  /** Issued by a future trusted observation source, not a browser or a retry attempt. */
  checkId: string;
  checkedAtMs: number;
  outcome: "missing" | "present" | "failed" | "timeout" | "inconclusive";
}

const MIN_CONFIRMATION_INTERVAL_MS = 24 * 60 * 60 * 1000;

/** Pure fixture. Confirmation is evidence only and never mutates a site. */
export function evaluateOwnershipLossFixture({
  proof,
  nowMs,
  observations,
}: {
  proof: ProofBinding;
  nowMs: number;
  observations: readonly Observation[];
}): "keep_verified" | "loss_confirmed" {
  if (
    !Number.isSafeInteger(nowMs) ||
    !Number.isSafeInteger(proof.verifiedAtMs) ||
    !proof.workspaceId ||
    !proof.siteId ||
    !proof.verificationId
  )
    return "keep_verified";
  const scoped = observations.filter(
    (row) =>
      row.workspaceId === proof.workspaceId &&
      row.siteId === proof.siteId &&
      row.verificationId === proof.verificationId &&
      row.verifiedAtMs === proof.verifiedAtMs,
  );
  const ids = new Set<string>();
  for (const row of scoped) {
    if (
      !row.checkId ||
      ids.has(row.checkId) ||
      !Number.isSafeInteger(row.checkedAtMs) ||
      row.checkedAtMs < proof.verifiedAtMs ||
      row.checkedAtMs > nowMs
    )
      return "keep_verified";
    ids.add(row.checkId);
  }
  const lastPresent = scoped.reduce(
    (last, row) => (row.outcome === "present" ? Math.max(last, row.checkedAtMs) : last),
    -Infinity,
  );
  const misses = scoped.filter((row) => row.outcome === "missing" && row.checkedAtMs > lastPresent);
  let first = Infinity;
  let last = -Infinity;
  for (const miss of misses) {
    first = Math.min(first, miss.checkedAtMs);
    last = Math.max(last, miss.checkedAtMs);
  }
  return last - first >= MIN_CONFIRMATION_INTERVAL_MS ? "loss_confirmed" : "keep_verified";
}
