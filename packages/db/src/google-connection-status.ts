import type { Client } from "pg";

interface Scope {
  workspaceId: string;
  siteId: string;
  provider: "gsc" | "ga4";
  sessionId: string;
}
interface StatusRow {
  status: "not_connected" | "connected" | "disconnected" | "unavailable";
  revision: number | null;
}

/** Metadata only, in a trusted fresh tenant transaction with the authenticated actor set. */
export async function readGoogleConnectionStatus(db: Pick<Client, "query">, scope: Scope) {
  const { workspaceId, siteId, provider, sessionId } = scope;
  const result = await db.query<StatusRow>(
    `select case when c.revision is null then 'not_connected'
                 when c.origin <> 'https://' || s.domain::text or c.host_filter <> s.domain::text then 'unavailable'
                 else c.status end as status, c.revision
       from sv_sites s left join sv_google_connections c
         on c.workspace_id=s.workspace_id and c.site_id=s.id and c.provider=$3
      where s.workspace_id=$1 and s.id=$2 and $3 in ('gsc','ga4') and s.status='verified' and s.archived_at is null
        and current_member_role() in ('owner','admin') and sv_google_active_actor_session($4)`,
    [workspaceId, siteId, provider, sessionId],
  );
  const row = result.rows[0];
  if (row === undefined || row.status === "unavailable") return null;
  return { status: row.status, revision: row.revision ?? 0 };
}
