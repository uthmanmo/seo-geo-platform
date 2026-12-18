import { firstPartyHistoryWindows, type HistoryPeriod } from "./first-party-history.ts";

interface SiteScope {
  workspaceId: string;
  siteId: string;
}
interface Cohort extends SiteScope {
  lineage: string;
  host: string;
  query: string;
  country: string;
  device: "desktop" | "mobile" | "tablet";
  searchType: string;
}
interface PageDay {
  day: string;
  page: string;
  impressions: number;
  clicks: number;
}
interface QueryWindow {
  cohort: Cohort;
  period: HistoryPeriod;
  /** The source adapter must explicitly mark suppression, truncation or unknown coverage. */
  coverage: "reported" | "suppressed_or_unknown";
  rows: readonly PageDay[];
}
interface Rule {
  version: "fixture-v1";
  minPageImpressions: number;
  minWindowImpressions: number;
  minLeadBasisPoints: number;
}
interface PageEvidence {
  page: string;
  impressions: number;
  clicks: number;
}

function exactPage(page: string, host: string) {
  if (page.length > 2048 || !page.startsWith(`https://${host}/`)) return false;
  try {
    const url = new URL(page);
    return (
      url.hostname === host &&
      !url.port &&
      !url.username &&
      !url.password &&
      !url.hash &&
      url.href === page
    );
  } catch {
    return false;
  }
}

function aggregate(window: QueryWindow, rule: Rule) {
  if (window.coverage !== "reported" || window.rows.length > 2000) return null;
  const byPage = new Map<string, PageEvidence>();
  const seen = new Set<string>();
  const days = new Set<string>();
  let total = 0;
  for (const row of window.rows) {
    if (
      !firstPartyHistoryWindows({ from: row.day, through: row.day }) ||
      row.day < window.period.from ||
      row.day > window.period.through ||
      !exactPage(row.page, window.cohort.host) ||
      !Number.isSafeInteger(row.impressions) ||
      !Number.isSafeInteger(row.clicks) ||
      row.impressions < 1 ||
      row.clicks < 0 ||
      row.clicks > row.impressions
    )
      return null;
    const id = `${row.day}:${row.page}`;
    if (seen.has(id)) return null;
    seen.add(id);
    days.add(row.day);
    total += row.impressions;
    if (!Number.isSafeInteger(total)) return null;
    const sums = byPage.get(row.page) ?? { page: row.page, impressions: 0, clicks: 0 };
    sums.impressions += row.impressions;
    sums.clicks += row.clicks;
    byPage.set(row.page, sums);
  }
  if (days.size !== 14 || total < rule.minWindowImpressions) return null;
  const pages = [...byPage.values()].sort(
    (a, b) => b.impressions - a.impressions || a.page.localeCompare(b.page),
  );
  const leader = pages[0];
  if (!leader || leader.impressions < rule.minPageImpressions) return null;
  const second = pages[1]?.impressions ?? 0;
  const gap = leader.impressions - second;
  if (gap <= 0 || BigInt(gap) * 10_000n < BigInt(total) * BigInt(rule.minLeadBasisPoints))
    return null;
  return { total, pages, leader: leader.page };
}

/** Offline only. The selected scope must come from the caller's trusted context, not from the rows. */
export function detectCannibalizationFixture(
  selectedSite: SiteScope,
  current: QueryWindow,
  prior: QueryWindow,
  rule: Rule,
) {
  const insufficient = { status: "insufficient_evidence" } as const;
  const a = current.cohort;
  const b = prior.cohort;
  const windows = firstPartyHistoryWindows(current.period);
  if (
    !selectedSite.workspaceId ||
    !selectedSite.siteId ||
    a.workspaceId !== selectedSite.workspaceId ||
    b.workspaceId !== selectedSite.workspaceId ||
    a.siteId !== selectedSite.siteId ||
    b.siteId !== selectedSite.siteId ||
    windows?.length !== 14 ||
    windows.prior.from !== prior.period.from ||
    windows.prior.through !== prior.period.through ||
    !a.lineage ||
    !a.host ||
    !a.query.trim() ||
    a.query.length > 512 ||
    !a.country ||
    a.lineage !== b.lineage ||
    a.host !== b.host ||
    a.query !== b.query ||
    a.country !== b.country ||
    a.device !== b.device ||
    a.searchType !== "web" ||
    b.searchType !== "web" ||
    !Number.isSafeInteger(rule.minPageImpressions) ||
    !Number.isSafeInteger(rule.minWindowImpressions) ||
    !Number.isSafeInteger(rule.minLeadBasisPoints) ||
    rule.minPageImpressions < 1 ||
    rule.minWindowImpressions < 1 ||
    rule.minLeadBasisPoints < 1 ||
    rule.minLeadBasisPoints > 10_000
  )
    return insufficient;
  const now = aggregate(current, rule);
  const before = aggregate(prior, rule);
  if (!now || !before) return insufficient;
  const qualifies = (result: typeof now, page: string) =>
    result.pages.some((p) => p.page === page && p.impressions >= rule.minPageImpressions);
  const both = now.pages.filter(
    (p) => p.impressions >= rule.minPageImpressions && qualifies(before, p.page),
  );
  const switched = now.leader !== before.leader;
  if (
    both.length < 2 ||
    (switched && (!qualifies(now, before.leader) || !qualifies(before, now.leader)))
  )
    return insufficient;
  return {
    status: switched ? "candidate" : "multiple_pages_observed",
    version: rule.version,
    thresholds: { ...rule },
    cohort: { ...a },
    windows,
    current: now,
    prior: before,
    limitation: "query_page_rows_observed_only",
  } as const;
}
