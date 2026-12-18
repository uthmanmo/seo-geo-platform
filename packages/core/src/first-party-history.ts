/** Source days are Gregorian calendar labels, not observations at UTC midnight. */
const DAY_MS = 86_400_000;
export const MAX_HISTORY_WINDOW_DAYS = 31;

export interface HistoryPeriod {
  from: string;
  through: string;
}

function dayIndex(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000-")) return NaN;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
    ? time / DAY_MS
    : NaN;
}

/** Compare adjacent equal-length inclusive windows; never convert a source day to another zone. */
export function firstPartyHistoryWindows(period: HistoryPeriod) {
  const from = dayIndex(period.from);
  const through = dayIndex(period.through);
  const length = through - from + 1;
  if (!Number.isInteger(length) || length < 1 || length > MAX_HISTORY_WINDOW_DAYS) return null;
  const priorStart = new Date((from - length) * DAY_MS).toISOString().slice(0, 10);
  if (!Number.isFinite(dayIndex(priorStart))) return null;
  return {
    current: { from: period.from, through: period.through },
    prior: { from: priorStart, through: new Date((from - 1) * DAY_MS).toISOString().slice(0, 10) },
    length,
  };
}

interface SearchDay {
  day: string;
  quality: "complete" | "partial";
  clicks: number | null;
  impressions: number | null;
}

interface SearchWindow {
  period: HistoryPeriod;
  /** Opaque identity for one trusted workspace/site/property/query-shape binding. */
  lineage: string;
  timezone: string;
  rows: readonly SearchDay[];
}
function summarizeSearch(window: SearchWindow, expectedDays: number) {
  if (window.rows.length !== expectedDays) return null;
  let clicks = 0;
  let impressions = 0;
  const seen = new Set<string>();
  for (const row of window.rows) {
    if (
      row.quality !== "complete" ||
      !Number.isFinite(dayIndex(row.day)) ||
      row.day < window.period.from ||
      row.day > window.period.through ||
      seen.has(row.day) ||
      row.clicks === null ||
      row.impressions === null ||
      !Number.isSafeInteger(row.clicks) ||
      !Number.isSafeInteger(row.impressions) ||
      row.clicks < 0 ||
      row.impressions < row.clicks
    )
      return null;
    seen.add(row.day);
    clicks += row.clicks;
    impressions += row.impressions;
    if (!Number.isSafeInteger(clicks) || !Number.isSafeInteger(impressions)) return null;
  }
  return { clicks, impressions, ctr: impressions === 0 ? null : clicks / impressions };
}

function compareMatchedWindows(current: SearchWindow, prior: SearchWindow, length: number) {
  if (
    !current.lineage ||
    current.lineage !== prior.lineage ||
    !current.timezone ||
    current.timezone !== prior.timezone
  )
    return null;
  try {
    new Intl.DateTimeFormat("en", { timeZone: current.timezone });
  } catch {
    return null;
  }
  const now = summarizeSearch(current, length);
  const before = summarizeSearch(prior, length);
  if (!now || !before) return null;
  const absoluteClicks = now.clicks - before.clicks;
  return {
    current: now,
    prior: before,
    absoluteClicks,
    relativeClicks: before.clicks === 0 ? null : absoluteClicks / before.clicks,
  };
}

/** No comparisons across partial coverage, property switches or timezone changes. */
export function compareFirstPartySearchWindows(current: SearchWindow, prior: SearchWindow) {
  const windows = firstPartyHistoryWindows(current.period);
  if (!windows) return null;
  if (prior.period.from !== windows.prior.from || prior.period.through !== windows.prior.through)
    return null;
  return compareMatchedWindows(current, prior, windows.length);
}

function yearEarlier(day: string) {
  const year = Number(day.slice(0, 4)) - 1;
  return `${String(year).padStart(4, "0")}${day.slice(4)}`;
}

/** Compare the same calendar dates, with no shifted or shortened leap-day windows. */
export function compareFirstPartySearchYearOverYear(
  current: SearchWindow,
  previousYear: SearchWindow,
) {
  const length = dayIndex(current.period.through) - dayIndex(current.period.from) + 1;
  if (!Number.isInteger(length) || length < 1 || length > MAX_HISTORY_WINDOW_DAYS) return null;
  if (
    previousYear.period.from !== yearEarlier(current.period.from) ||
    previousYear.period.through !== yearEarlier(current.period.through) ||
    dayIndex(previousYear.period.through) - dayIndex(previousYear.period.from) + 1 !== length
  )
    return null;
  return compareMatchedWindows(current, previousYear, length);
}
