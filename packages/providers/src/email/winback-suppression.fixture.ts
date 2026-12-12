import { renderTrialEmail, type TrialEmailInput } from "./templates/trial.ts";
import type { RenderedEmail } from "./types.ts";

interface ConsentSnapshot {
  recipientRef: string;
  revision: string;
  permission: "opted_in" | "opted_out" | "unknown";
}

/** Synthetic render review only. It cannot send, enqueue, read consent, or change it. */
export function renderWinbackReviewFixture(input: {
  expected: { recipientRef: string; revision: string };
  snapshots: readonly ConsentSnapshot[];
  template: Pick<TrialEmailInput, "locale" | "appUrl" | "name">;
}): RenderedEmail | null {
  const { recipientRef, revision } = input.expected;
  if (!recipientRef || !revision || input.snapshots.length !== 1) return null;
  const latest = input.snapshots[0];
  if (
    latest?.recipientRef !== recipientRef ||
    latest.revision !== revision ||
    latest.permission !== "opted_in"
  ) {
    return null;
  }
  return renderTrialEmail({ ...input.template, id: "trial-winback", marketingOptIn: true });
}
