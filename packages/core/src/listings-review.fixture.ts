interface LocationScope {
  workspaceId: string;
  siteId: string;
  locationId: string;
}

interface FixtureActor {
  workspaceId: string;
  userId: string;
  assignments: readonly LocationScope[];
}

type Check = "unchecked" | "matches" | "mismatch";
const samples = {
  thanks: "Thank you for taking the time to leave a review.",
  acknowledge: "Thank you for the feedback. We appreciate you bringing this to our attention.",
} as const;

interface Draft {
  revision: number;
  reviewTarget: symbol;
  status: "draft" | "reviewed";
  delivery: "not_sent";
  text: string;
}

/** In-memory fictional desk only. Actors are supplied by tests, never authenticated here. */
export function createLocalListingsReviewFixture(location: LocationScope) {
  const { workspaceId, siteId, locationId } = location;
  let contact: Check = "mismatch";
  let hours: Check = "unchecked";
  let draft: Draft | null = null;
  const allowed = (actor: FixtureActor) =>
    Boolean(workspaceId && siteId && locationId && actor.userId) &&
    actor.workspaceId === workspaceId &&
    actor.assignments.some(
      (scope) =>
        scope.workspaceId === workspaceId &&
        scope.siteId === siteId &&
        scope.locationId === locationId,
    );
  const inspect = (actor: FixtureActor) =>
    allowed(actor)
      ? {
          workspaceId,
          siteId,
          locationId,
          source: "manual_fixture" as const,
          providerVerified: false as const,
          contact,
          hours,
          draft: draft === null ? null : { ...draft },
        }
      : null;

  return {
    inspect,
    check(actor: FixtureActor, observations: { contact: Check; hours: Check }) {
      if (!allowed(actor)) return null;
      contact = observations.contact;
      hours = observations.hours;
      return inspect(actor);
    },
    writeDraft(actor: FixtureActor, sample: keyof typeof samples) {
      if (!allowed(actor) || !Object.hasOwn(samples, sample)) return null;
      draft = {
        revision: (draft?.revision ?? 0) + 1,
        reviewTarget: Symbol(),
        status: "draft",
        delivery: "not_sent",
        text: samples[sample],
      };
      return { ...draft };
    },
    markReviewed(actor: FixtureActor, expectedTarget: symbol) {
      if (!allowed(actor) || draft?.reviewTarget !== expectedTarget || draft.status !== "draft") {
        return null;
      }
      draft = { ...draft, status: "reviewed" };
      return { ...draft };
    },
  };
}
