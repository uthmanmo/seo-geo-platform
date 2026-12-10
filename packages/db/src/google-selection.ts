import type { Client } from "pg";

type Queryable = Pick<Client, "query">;
interface Scope {
  workspaceId: string;
  siteId: string;
  provider: "gsc" | "ga4";
}
interface Selection extends Scope {
  property: string;
  origin: string;
  hostFilter: string;
}

/** Calls the guarded database CAS inside a fresh authenticated tenant transaction. */
export async function storeGoogleSelection(
  db: Queryable,
  selection: Selection,
  expectedRevision: number,
  actorId: string,
  sealed: string,
  sessionId: string,
  expiresAt: number,
): Promise<number | null> {
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= 0 || expiresAt > 8.64e15) return null;
  if (!Number.isInteger(expectedRevision) || expectedRevision < 0 || expectedRevision >= 2147483647)
    return null;
  const { workspaceId, siteId, provider, property, origin, hostFilter } = selection;
  const result = await db.query<{ revision: number | null }>(
    "select sv_google_commit_selection($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) as revision",
    [
      workspaceId,
      siteId,
      provider,
      property,
      origin,
      hostFilter,
      sealed,
      actorId,
      expectedRevision,
      sessionId,
      new Date(expiresAt),
    ],
  );
  return result.rows[0]?.revision ?? null;
}

/** No deletion, revocation or outbound request. Return null on stale or already-disconnected row. */
export async function markGoogleDisconnected(
  db: Queryable,
  scope: Scope,
  expectedRevision: number,
  actorId: string,
): Promise<number | null> {
  const result = await db.query<{ revision: number }>(
    `update sv_google_connections set revision=revision+1,status='disconnected',changed_by=$5
     where workspace_id=$1 and site_id=$2 and provider=$3 and revision=$4 and status='connected' returning revision`,
    [scope.workspaceId, scope.siteId, scope.provider, expectedRevision, actorId],
  );
  return result.rows[0]?.revision ?? null;
}
