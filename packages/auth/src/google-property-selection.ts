type Provider = "gsc" | "ga4";
interface Site {
  workspaceId: string;
  siteId: string;
  origin: string;
  verified: boolean;
}
interface Property {
  provider: Provider;
  property: string;
  label: string;
}
interface Scope {
  workspaceId: string;
  siteId: string;
  provider: Provider;
  revision: number;
}
interface Inventory extends Scope {
  origin: string;
  expiresAt: number;
  entries: readonly Property[];
}
interface Connection extends Scope {
  origin: string;
  status: "connected" | "disconnected";
  property: string;
  hostFilter: string;
}

function verifiedOrigin(site: Site): URL | null {
  if (!site.verified) return null;
  try {
    const origin = new URL(site.origin);
    return ["http:", "https:"].includes(origin.protocol) &&
      origin.origin === site.origin &&
      origin.port === ""
      ? origin
      : null;
  } catch {
    return null;
  }
}

/** Only a trusted server-side provider inventory is allowed here, never a browser payload. */
export function propertyChoices(
  site: Site,
  provider: Provider,
  entries: readonly Property[],
): Property[] {
  const origin = verifiedOrigin(site);
  if (origin === null) return [];
  return entries.filter((entry) => {
    if (entry.provider !== provider) return false;
    if (provider === "ga4") return /^properties\/[1-9][0-9]*$/.test(entry.property);
    return (
      entry.property === `${origin.origin}/` || entry.property === `sc-domain:${origin.hostname}`
    );
  });
}

const validRevision = (revision: number) =>
  Number.isSafeInteger(revision) && revision >= 0 && revision < Number.MAX_SAFE_INTEGER;

/** Pure rule for an authorized connection manager. Store writes must compare-and-swap revision. */
export function selectProperty(
  site: Site,
  current: Scope,
  inventory: Inventory,
  choice: string,
  now: number,
  confirmedOrigin?: string,
): Connection {
  const origin = verifiedOrigin(site);
  if (
    origin === null ||
    current.workspaceId !== site.workspaceId ||
    current.siteId !== site.siteId ||
    inventory.workspaceId !== current.workspaceId ||
    inventory.siteId !== current.siteId ||
    inventory.origin !== site.origin ||
    inventory.provider !== current.provider ||
    inventory.revision !== current.revision ||
    !validRevision(current.revision) ||
    !Number.isFinite(now) ||
    !Number.isFinite(inventory.expiresAt) ||
    inventory.expiresAt <= now
  )
    throw new Error("invalid_inventory");
  if (
    !propertyChoices(site, current.provider, inventory.entries).some(
      (item) => item.property === choice,
    )
  )
    throw new Error("unavailable_property");
  if (current.provider === "ga4" && confirmedOrigin !== site.origin)
    throw new Error("host_confirmation_required");
  return {
    workspaceId: current.workspaceId,
    siteId: current.siteId,
    provider: current.provider,
    revision: current.revision + 1,
    origin: site.origin,
    property: choice,
    hostFilter: origin.hostname,
    status: "connected",
  };
}

/** Local lifecycle state only. No Google revocation, deletion or ongoing work. */
export function disconnectProperty(current: Connection, expectedRevision: number): Connection {
  if (!validRevision(current.revision) || current.revision !== expectedRevision)
    throw new Error("stale_revision");
  if (current.status === "disconnected") return current;
  return { ...current, revision: current.revision + 1, status: "disconnected" };
}
