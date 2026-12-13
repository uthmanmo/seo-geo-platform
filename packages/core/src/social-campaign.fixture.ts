interface Scope {
  workspaceId: string;
  campaignId: string;
}
interface Actor extends Scope {
  userId: string;
  role: "author" | "reviewer";
}
interface Note {
  channel: string;
  locale: string;
  text: string;
}
interface Draft extends Note {
  authorId: string;
  revision: number;
  target: symbol;
  status: "draft" | "ready_for_manual_review" | "changes_requested";
  feedback: Readonly<{ reason: "check_claim" | "adjust_tone"; reviewerId: string }> | null;
}

/** Unmounted synthetic desk. Actor facts come from fixtures, not requests. No publish capability. */
export function createSocialCampaignFixture({ workspaceId, campaignId }: Scope) {
  let draft: Draft | null = null;
  const allowed = (actor: Actor) =>
    Boolean(workspaceId && campaignId && actor.userId) &&
    actor.workspaceId === workspaceId &&
    actor.campaignId === campaignId;
  const reviewable = (actor: Actor, target: symbol) =>
    allowed(actor) &&
    actor.role === "reviewer" &&
    draft?.status === "draft" &&
    draft.target === target &&
    draft.authorId !== actor.userId
      ? draft
      : null;
  const snapshot = (current: Draft) => ({
    ...current,
    feedback: current.feedback === null ? null : { ...current.feedback },
  });
  return {
    inspect(actor: Actor) {
      return allowed(actor) && draft !== null ? snapshot(draft) : null;
    },
    write(actor: Actor, { channel, locale, text }: Note) {
      if (
        !allowed(actor) ||
        actor.role !== "author" ||
        (channel !== "linkedin" && channel !== "instagram") ||
        (locale !== "ar" && locale !== "en") ||
        !text.trim() ||
        text.length > 2000
      )
        return null;
      draft = {
        channel,
        locale,
        text,
        authorId: actor.userId,
        revision: (draft?.revision ?? 0) + 1,
        target: Symbol(),
        status: "draft",
        feedback: null,
      };
      return snapshot(draft);
    },
    review(actor: Actor, target: symbol) {
      const current = reviewable(actor, target);
      if (current === null) return null;
      draft = { ...current, status: "ready_for_manual_review" };
      return snapshot(draft);
    },
    requestChanges(actor: Actor, target: symbol, reason: string) {
      const current = reviewable(actor, target);
      if (current === null || (reason !== "check_claim" && reason !== "adjust_tone")) return null;
      draft = {
        ...current,
        status: "changes_requested",
        feedback: { reason, reviewerId: actor.userId },
      };
      return snapshot(draft);
    },
  };
}
