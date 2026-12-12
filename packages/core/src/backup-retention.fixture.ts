const DAY_MS = 86_400_000;

interface InventoryEntry {
  scope: string;
  versionId: string;
  completedAtMs: number;
  state: "verified" | "unverified";
  held: boolean;
}

/** Pure synthetic inventory review. No storage handle or permission to rotate is returned. */
export function planBackupRetentionReviewFixture(input: {
  scope: string;
  nowMs: number;
  retentionDays: number;
  complete: boolean;
  entries: readonly InventoryEntry[];
}): { status: "blocked" } | { status: "review_only"; versionIds: string[] } {
  const duration = input.retentionDays * DAY_MS;
  const cutoff = input.nowMs - duration;
  if (
    !input.complete ||
    !input.scope.trim() ||
    !Number.isSafeInteger(input.nowMs) ||
    !Number.isSafeInteger(input.retentionDays) ||
    input.retentionDays < 1 ||
    !Number.isSafeInteger(duration) ||
    !Number.isSafeInteger(cutoff)
  ) {
    return { status: "blocked" };
  }
  const seen = new Set<string>();
  const versionIds: string[] = [];
  for (const entry of input.entries) {
    if (
      entry.scope !== input.scope ||
      !entry.versionId.trim() ||
      seen.has(entry.versionId) ||
      typeof entry.held !== "boolean" ||
      !Number.isSafeInteger(entry.completedAtMs) ||
      entry.completedAtMs > input.nowMs
    ) {
      return { status: "blocked" };
    }
    seen.add(entry.versionId);
    if (entry.state === "verified" && !entry.held && entry.completedAtMs < cutoff) {
      versionIds.push(entry.versionId);
    }
  }
  return { status: "review_only", versionIds };
}
