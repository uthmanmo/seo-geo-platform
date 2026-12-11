interface HistoryRequest {
  workspaceId: string;
  siteId: string;
  from: string;
  through: string;
}

interface AuditSnapshot {
  snapshotId: string;
  sourceDate: string;
  pagesFound: number;
}

const safeUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cap = 100;

function isoDay(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day.startsWith("0000-")) return NaN;
  const millis = Date.parse(`${day}T00:00:00Z`);
  return Number.isFinite(millis) && new Date(millis).toISOString().slice(0, 10) === day
    ? millis / 86_400_000
    : NaN;
}

/** Local audit snapshots only. Caller must establish a member transaction and feature entitlement. */
export async function readAuditHistoryFixture(
  db: { query(sql: string, values: (string | number)[]): Promise<{ rows: AuditSnapshot[] }> },
  input: HistoryRequest,
) {
  const { workspaceId, siteId, from, through } = input;
  const days = isoDay(through) - isoDay(from) + 1;
  if (
    !safeUuid.test(workspaceId) ||
    !safeUuid.test(siteId) ||
    !Number.isInteger(days) ||
    days < 1 ||
    days > 31
  )
    return { status: "invalid_window" } as const;
  const { rows } = await db.query(
    `select a.id as "snapshotId", to_char(a.finished_at at time zone 'UTC','YYYY-MM-DD') as "sourceDate",
            a.pages_found as "pagesFound"
       from sv_audit_runs a
       join sv_sites s on s.workspace_id=a.workspace_id and s.id=a.site_id
      where a.workspace_id=$1 and a.site_id=$2 and a.status='completed'
        and s.status='verified' and s.archived_at is null
        and current_member_role() is not null
        and a.finished_at >= ($3::date::timestamp at time zone 'UTC')
        and a.finished_at < (($4::date+1)::timestamp at time zone 'UTC')
      order by a.finished_at, a.id limit $5`,
    [workspaceId, siteId, from, through, cap + 1],
  );
  if (rows.length === 0) return { status: "not_observed" } as const;
  if (rows.length > cap) return { status: "narrow_window" } as const;
  return { status: "available", sourceTimezone: "UTC", rows } as const;
}
