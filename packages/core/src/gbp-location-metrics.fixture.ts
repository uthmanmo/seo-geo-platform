// Offline only. Inputs are trusted synthetic facts, not authentication or provider credentials.
interface Binding {
  workspaceId: string;
  siteId: string;
  locationId: string;
}

interface Grant extends Binding {
  ownerId: string;
  state: "allowed" | "revoked" | "denied" | "stopped";
  revision: number;
}

interface Snapshot extends Binding {
  revision: number;
  day: string;
  market: string;
  websiteClicks: number | null;
  [field: string]: unknown;
}

function sameBinding(a: Binding, b: Binding): boolean {
  return a.workspaceId === b.workspaceId && a.siteId === b.siteId && a.locationId === b.locationId;
}

function validDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day.startsWith("0000-")) return false;
  const timestamp = Date.parse(`${day}T00:00:00Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === day;
}

/** No transport, persistence, routes, recommendations or actions. Do not mount as a real access check. */
export function readGbpLocationMetricsFixture({
  binding,
  actorId,
  grant,
  snapshot,
}: {
  binding: Binding;
  actorId: string;
  grant: Grant | null;
  snapshot: Snapshot | null;
}) {
  if (
    !grant ||
    !actorId ||
    !binding.workspaceId ||
    !binding.siteId ||
    !binding.locationId ||
    actorId !== grant.ownerId ||
    !sameBinding(binding, grant) ||
    !Number.isSafeInteger(grant.revision) ||
    grant.revision < 1
  )
    return { status: "denied" } as const;
  if (grant.state !== "allowed") return { status: grant.state } as const;
  if (!snapshot) return { status: "missing" } as const;
  const { day, market, websiteClicks } = snapshot;
  if (
    !sameBinding(binding, snapshot) ||
    snapshot.revision !== grant.revision ||
    !validDay(day) ||
    !/^[A-Z]{2}$/.test(market) ||
    (websiteClicks !== null && (!Number.isSafeInteger(websiteClicks) || websiteClicks < 0))
  )
    return { status: "unavailable" } as const;
  if (websiteClicks === null) return { status: "missing" } as const;
  return { status: "available", day, market, websiteClicks } as const;
}
