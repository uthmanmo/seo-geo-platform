import { isUuid } from "@seo-geo/tenancy";

const MAX_CONFIG_LENGTH = 32_768;

/** One server-side paid entitlement; never inferred from a workspace's displayed plan or balance. */
export function configuredAuditEntitlement(
  raw: string | undefined,
  workspaceId: string,
  now: Date,
) {
  if (
    !raw ||
    raw.length > MAX_CONFIG_LENGTH ||
    !isUuid(workspaceId) ||
    !Number.isFinite(now.getTime())
  )
    return null;
  const grants = new Map<string, { plan: "basic" | "pro" | "agency"; expires: number }>();
  try {
    const records: unknown = JSON.parse(raw);
    if (!Array.isArray(records)) return null;
    for (const item of records as unknown[]) {
      if (typeof item !== "object" || item === null || Array.isArray(item)) return null;
      const row = item as Record<string, unknown>;
      const { workspaceId: id, plan, expiresAt } = row;
      if (
        Object.keys(row).length !== 3 ||
        typeof id !== "string" ||
        !isUuid(id) ||
        (plan !== "basic" && plan !== "pro" && plan !== "agency") ||
        typeof expiresAt !== "string" ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(expiresAt)
      )
        return null;
      const key = id.toLowerCase();
      const expires = Date.parse(expiresAt);
      if (
        grants.has(key) ||
        !Number.isFinite(expires) ||
        new Date(expires).toISOString() !== expiresAt.replace(/Z$/, ".000Z")
      )
        return null;
      grants.set(key, { plan, expires });
    }
  } catch {
    return null;
  }
  const grant = grants.get(workspaceId.toLowerCase());
  return grant && grant.expires > now.getTime()
    ? { workspaceId, status: "active" as const, plan: grant.plan }
    : null;
}
