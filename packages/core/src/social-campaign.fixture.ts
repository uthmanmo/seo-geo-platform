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
  status: "draft" | "ready_for_manual_review";
}

/** Unmounted synthetic desk. Actor facts come from fixtures, not requests. No publish capability. */
export function createSocialCampaignFixture({ workspaceId, campaignId }: Scope) {
  let draft: Draft | null = null;
  const allowed = (actor: Actor) =>
    Boolean(workspaceId && campaignId && actor.userId) &&
    actor.workspaceId === workspaceId &&
    actor.campaignId === campaignId;
  return {
    inspect(actor: Actor) {
      return allowed(actor) && draft !== null ? { ...draft } : null;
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
      };
      return { ...draft };
    },
    review(actor: Actor, target: symbol) {
      if (
        !allowed(actor) ||
        actor.role !== "reviewer" ||
        draft?.status !== "draft" ||
        draft.target !== target ||
        draft.authorId === actor.userId
      )
        return null;
      draft = { ...draft, status: "ready_for_manual_review" };
      return { ...draft };
    },
  };
}
