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

/** Call only in an authenticated owner/admin transaction with RLS context already set. */
export async function storeGoogleSelection(
  db: Queryable,
  selection: Selection,
  expectedRevision: number,
  actorId: string,
  sealed: string,
): Promise<number | null> {
  const { workspaceId, siteId, provider, property, origin, hostFilter } = selection;
  const values = [workspaceId, siteId, provider, property, origin, hostFilter, sealed, actorId];
  const query =
    expectedRevision === 0
      ? `insert into sv_google_connections (workspace_id,site_id,provider,property_ref,origin,host_filter,sealed_grant,changed_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (workspace_id,site_id,provider) do nothing returning revision`
      : `update sv_google_connections set property_ref=$4,origin=$5,host_filter=$6,sealed_grant=$7,changed_by=$8,status='connected',revision=revision+1
     where workspace_id=$1 and site_id=$2 and provider=$3 and revision=$9 returning revision`;
  const result = await db.query<{ revision: number }>(
    query,
    expectedRevision === 0 ? values : [...values, expectedRevision],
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
