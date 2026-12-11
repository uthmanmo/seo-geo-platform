import type { Client } from "pg";

interface Window {
  workspaceId: string;
  siteId: string;
  provider: "gsc" | "ga4";
  sessionId: string;
  revision: number;
  from: string;
  through: string;
}
interface Row {
  day: string;
  source_timezone: string;
  clicks: string | null;
  sessions: string | null;
  key_events: number | null;
  quality: "complete" | "partial";
}
const dayMs = 86_400_000;
function day(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000-")) return NaN;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value
    ? parsed
    : NaN;
}

/** Read inside a fresh trusted member transaction. The bound session must come from server auth. */
export async function readGoogleDailyReportWindow(db: Pick<Client, "query">, input: Window) {
  const { workspaceId, siteId, provider, sessionId, revision, from, through } = input;
  const days = (day(through) - day(from)) / dayMs + 1;
  if (
    !Number.isFinite(days) ||
    days < 1 ||
    days > 31 ||
    !Number.isInteger(revision) ||
    revision < 1 ||
    revision > 2147483647
  )
    return { status: "invalid_window" } as const;
  await db.query("select set_config('app.google_session_id',$1,true)", [sessionId]);
  const { rows } = await db.query<Row>(
    `select to_char(report_day,'YYYY-MM-DD') as day, source_timezone, clicks, sessions, key_events, quality
       from sv_google_daily_reports
      where workspace_id=$1 and site_id=$2 and provider=$3 and connection_revision=$4
        and report_day between $5::date and $6::date order by report_day`,
    [workspaceId, siteId, provider, revision, from, through],
  );
  const timezone = rows[0]?.source_timezone;
  if (timezone === undefined) return { status: "no_data" } as const;
  if (rows.some((row) => row.source_timezone !== timezone))
    return { status: "unsupported" } as const;
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone });
  } catch {
    return { status: "unsupported" } as const;
  }
  const quality =
    rows.length < days || rows.some((row) => row.quality === "partial") ? "partial" : "complete";
  return {
    status: "available",
    timezone,
    quality,
    rows: rows.map((row) => {
      const value = provider === "gsc" ? row.clicks : row.sessions;
      return {
        day: row.day,
        primary: value === null ? null : Number(value),
        keyEvents: row.key_events,
      };
    }),
  } as const;
}

/** Selects the current revision inside the actor's member transaction, never from the browser. */
export async function readCurrentGoogleDailyReport(
  db: Pick<Client, "query">,
  input: Omit<Window, "revision">,
) {
  const values = [input.workspaceId, input.siteId, input.provider, input.sessionId];
  const readRevision = async () => {
    const { rows } = await db.query<{ revision: number | null }>(
      "select sv_google_report_live_revision($1,$2,$3,$4) as revision",
      values,
    );
    return rows[0]?.revision ?? null;
  };
  const revision = await readRevision();
  if (revision === null) return { status: "unavailable" } as const;
  const result = await readGoogleDailyReportWindow(db, { ...input, revision });
  if (revision !== (await readRevision())) return { status: "unavailable" } as const;
  return result;
}
