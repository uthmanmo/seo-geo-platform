interface Scope {
  workspaceId: string;
  siteId: string;
  userId: string;
}
interface Input {
  observation: string;
  observedDay: string;
  market: string;
}
interface Note extends Input {
  source: "manual_fictional";
  domain: "competitor.invalid";
  sourceLink: "https://competitor.invalid/example";
  authorId: string;
  revision: number;
}
function isCalendarDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Unmounted manual-only synthetic notes; source links are inert text. */
export function createFictionalCompetitiveAdNotes({ workspaceId, siteId, userId }: Scope) {
  let current: Note | null = null;
  const allowed = (actor: Scope) =>
    Boolean(workspaceId && siteId && userId) &&
    actor.workspaceId === workspaceId &&
    actor.siteId === siteId &&
    actor.userId === userId;
  return {
    read(actor: Scope) {
      return allowed(actor) && current ? { ...current } : null;
    },
    record(actor: Scope, { observation, observedDay, market }: Input) {
      if (
        !allowed(actor) ||
        market !== "fictional_market" ||
        !isCalendarDay(observedDay) ||
        (observation !== "message_theme" && observation !== "landing_page_theme")
      )
        return null;
      current = {
        observation,
        observedDay,
        market,
        source: "manual_fictional",
        domain: "competitor.invalid",
        sourceLink: "https://competitor.invalid/example",
        authorId: userId,
        revision: (current?.revision ?? 0) + 1,
      };
      return { ...current };
    },
  };
}
