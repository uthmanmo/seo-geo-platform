import { neutraliseFormula } from "./csv-import.ts";
import { MAX_HISTORY_WINDOW_DAYS } from "./first-party-history.ts";

const HEADER =
  "schema_version,source,site_key,source_date,source_timezone,quality_state,snapshot_id,pages_found";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CAP = 100;
interface Snapshot {
  sourceDate: string;
  snapshotId: string;
  pagesFound: number | null;
}

function dayIndex(label: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(label) || label.startsWith("0000-")) return NaN;
  const ms = Date.parse(`${label}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === label
    ? ms / 86_400_000
    : NaN;
}

/** Defense in depth. The v1 field allowlist is intentionally narrower than this escaper. */
export function lookerCsvCell(text: string) {
  const safe =
    neutraliseFormula(text.trimStart()) !== text.trimStart() || /^[\t\r\n]/.test(text)
      ? `'${text}`
      : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Pure serializer for trusted shaped rows. Caller must check site, entitlement and session first. */
export function renderLookerAuditCsvFixture(input: {
  version: string;
  source: string;
  siteKey: string;
  from: string;
  through: string;
  rows: readonly Snapshot[];
}) {
  if (input.version !== "1") return { status: "unsupported_version" } as const;
  if (input.source !== "audit") return { status: "source_unavailable" } as const;
  const { siteKey, from, through, rows } = input;
  const days = dayIndex(through) - dayIndex(from) + 1;
  const invalid = { status: "invalid_input" } as const;
  if (
    !UUID.test(siteKey) ||
    !Number.isInteger(days) ||
    days < 1 ||
    days > MAX_HISTORY_WINDOW_DAYS ||
    rows.length > CAP
  )
    return invalid;
  if (!rows.length) return { status: "no_data" } as const;
  const seen = new Set<string>();
  const data = [...rows].sort(
    (a, b) => a.sourceDate.localeCompare(b.sourceDate) || a.snapshotId.localeCompare(b.snapshotId),
  );
  const lines = [HEADER];
  for (const { sourceDate, snapshotId, pagesFound } of data) {
    if (
      !UUID.test(snapshotId) ||
      seen.has(snapshotId) ||
      !Number.isFinite(dayIndex(sourceDate)) ||
      sourceDate < from ||
      sourceDate > through ||
      (pagesFound !== null &&
        (!Number.isSafeInteger(pagesFound) || pagesFound < 0 || pagesFound > 2147483647))
    )
      return invalid;
    seen.add(snapshotId);
    lines.push(
      [
        "1",
        "audit",
        siteKey,
        sourceDate,
        "UTC",
        pagesFound === null ? "partial" : "complete",
        snapshotId,
        pagesFound === null ? "" : String(pagesFound),
      ]
        .map(lookerCsvCell)
        .join(","),
    );
  }
  return {
    status: "ready",
    filename: "rasad-audit-v1.csv",
    contentType: "text/csv; charset=utf-8",
    csv: `${lines.join("\r\n")}\r\n`,
  } as const;
}
