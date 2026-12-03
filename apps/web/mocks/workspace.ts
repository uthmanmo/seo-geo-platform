export type WorkspaceRole = "owner" | "admin" | "editor" | "viewer";
export type ScreenScenario = "loading" | "empty" | "error" | "success" | "partial";

export interface CreditsPayload {
  /** Already formatted by the API. The UI must not derive a new balance. */
  balanceLabel: string;
}

export function showBalance(payload: CreditsPayload): string {
  return payload.balanceLabel;
}

export function canArchive(role: WorkspaceRole): boolean {
  return role !== "viewer";
}

export function adminMutationAllowed(staff: boolean, reason: string): boolean {
  return staff && reason.trim().length > 0;
}
