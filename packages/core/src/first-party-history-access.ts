interface Access {
  audit: "latest_only" | "history";
  advancedComparisons: boolean;
  exportCsv: boolean;
}

interface Membership {
  readonly workspaceId: string;
  readonly userId: string;
}

interface PaidEntitlement {
  readonly workspaceId: string;
  readonly status: "active" | "inactive" | "unknown";
  readonly plan: string;
}

/** Policy for trusted server records only. A workspace plan, credit balance or request is not proof of payment. */
export function firstPartyHistoryAccess(
  scope: Membership,
  member: Membership | null,
  paid: PaidEntitlement | null,
): Access | null {
  if (
    !member ||
    !scope.workspaceId ||
    !scope.userId ||
    member.workspaceId !== scope.workspaceId ||
    member.userId !== scope.userId
  )
    return null;
  if (paid?.status !== "active" || paid.workspaceId !== scope.workspaceId)
    return { audit: "latest_only", advancedComparisons: false, exportCsv: false };
  if (paid.plan === "pro" || paid.plan === "agency")
    return { audit: "history", advancedComparisons: true, exportCsv: true };
  return {
    audit: paid.plan === "basic" ? "history" : "latest_only",
    advancedComparisons: false,
    exportCsv: false,
  };
}
