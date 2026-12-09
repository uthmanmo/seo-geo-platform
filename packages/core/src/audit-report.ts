// Z2.6: report model from audit findings. Pure. Groups findings by code, counts pages, keeps a few
// sample URLs, and attaches a severity LABEL and a category from config. There is no score and no
// number is invented: the counts are counts. The severity labels are a product judgement made by
// the assistant (provisional) and the owner can change them in one place. Text shown to users is
// looked up by key (`audit.finding.<code>`) in i18n, so Arabic wording stays with native review.

export type Severity = "high" | "medium" | "low" | "info";
export type Category =
  "indexing" | "content" | "structure" | "international" | "technical" | "crawl";

export interface FindingMeta {
  severity: Severity;
  category: Category;
}

export const SEVERITY_SET_BY = "assistant_proposal";
export const SEVERITY_PROVISIONAL = true;

/** Provisional severity and category per finding code. Unknown codes fall back to info/technical. */
export const FINDING_META: Readonly<Record<string, FindingMeta>> = {
  noindex: { severity: "high", category: "indexing" },
  canonical_other_origin: { severity: "high", category: "indexing" },
  canonical_invalid: { severity: "high", category: "indexing" },
  canonical_multiple: { severity: "medium", category: "indexing" },
  canonical_missing: { severity: "medium", category: "indexing" },
  title_missing: { severity: "high", category: "content" },
  title_empty: { severity: "high", category: "content" },
  title_multiple: { severity: "medium", category: "content" },
  description_missing: { severity: "low", category: "content" },
  description_empty: { severity: "low", category: "content" },
  description_multiple: { severity: "low", category: "content" },
  h1_missing: { severity: "medium", category: "structure" },
  h1_multiple: { severity: "low", category: "structure" },
  heading_skip: { severity: "low", category: "structure" },
  html_lang_missing: { severity: "medium", category: "international" },
  hreflang_invalid: { severity: "medium", category: "international" },
  hreflang_duplicate: { severity: "medium", category: "international" },
  hreflang_no_self: { severity: "low", category: "international" },
  hreflang_no_x_default: { severity: "info", category: "international" },
  viewport_missing: { severity: "medium", category: "technical" },
  html_too_large: { severity: "medium", category: "technical" },
  redirect_other_origin: { severity: "info", category: "crawl" },
  robots_unreachable: { severity: "high", category: "crawl" },
  crawl_rate_limited: { severity: "high", category: "crawl" },
  canonical_host_redirect: { severity: "info", category: "crawl" },
  sitemap_missing: { severity: "low", category: "crawl" },
  sitemap_unreachable: { severity: "medium", category: "crawl" },
  sitemap_url_not_crawlable: { severity: "low", category: "crawl" },
  crawl_time_limit: { severity: "medium", category: "crawl" },
  start_disallowed: { severity: "high", category: "crawl" },
  nojs_no_content: { severity: "high", category: "content" },
  ai_crawler_blocked: { severity: "info", category: "crawl" },
  aeo_no_question_headings: { severity: "info", category: "content" },
  aeo_question_no_answer: { severity: "low", category: "content" },
  eeat_not_https: { severity: "info", category: "technical" },
  eeat_no_author: { severity: "low", category: "content" },
  eeat_no_date: { severity: "low", category: "content" },
  eeat_date_mismatch: { severity: "low", category: "content" },
  eeat_no_about_link: { severity: "info", category: "content" },
  eeat_no_contact_link: { severity: "info", category: "content" },
  eeat_no_policy_link: { severity: "info", category: "content" },
  voice_no_speakable: { severity: "info", category: "content" },
  voice_local_missing_property: { severity: "low", category: "structure" },
  chunk_no_subheadings: { severity: "info", category: "structure" },
  aeo_definition_not_first: { severity: "info", category: "content" },
  eeat_no_modified_date: { severity: "info", category: "content" },
  jsonld_invalid: { severity: "medium", category: "structure" },
  jsonld_no_type: { severity: "low", category: "structure" },
  jsonld_missing_property: { severity: "medium", category: "structure" },
  jsonld_faq_not_visible: { severity: "medium", category: "content" },
  jsonld_org_no_id: { severity: "info", category: "structure" },
  jsonld_org_no_sameas: { severity: "info", category: "structure" },
};

export type Area = "seo" | "geo" | "aeo" | "voice" | "trust";
export const AREAS: readonly Area[] = ["seo", "geo", "aeo", "voice", "trust"];

/** Which product area a finding code belongs to. A label only: there is no score per area (the
 * score is an owner decision). Codes not listed here are SEO. */
const AREA_BY_CODE: Readonly<Record<string, Area>> = {
  ai_crawler_blocked: "geo",
  nojs_no_content: "geo",
  jsonld_org_no_id: "geo",
  jsonld_org_no_sameas: "geo",
  jsonld_invalid: "aeo",
  jsonld_no_type: "aeo",
  jsonld_missing_property: "aeo",
  jsonld_faq_not_visible: "aeo",
  aeo_no_question_headings: "aeo",
  aeo_question_no_answer: "aeo",
  aeo_definition_not_first: "aeo",
  chunk_no_subheadings: "geo",
  voice_no_speakable: "voice",
  voice_local_missing_property: "voice",
  eeat_not_https: "trust",
  eeat_no_author: "trust",
  eeat_no_date: "trust",
  eeat_no_modified_date: "trust",
  eeat_date_mismatch: "trust",
  eeat_no_about_link: "trust",
  eeat_no_contact_link: "trust",
  eeat_no_policy_link: "trust",
};

export function areaFor(code: string): Area {
  return AREA_BY_CODE[code] ?? "seo";
}

const DEFAULT_META: FindingMeta = { severity: "info", category: "technical" };

/** http_status_404 and fetch_timeout style codes get a class-level meta. */
export function metaFor(code: string): FindingMeta {
  const known = FINDING_META[code];
  if (known !== undefined) return known;
  const m = /^http_status_(\d{3})$/.exec(code);
  if (m !== null) {
    const status = Number(m[1]);
    if (status >= 500) return { severity: "high", category: "crawl" };
    if (status >= 400) return { severity: "medium", category: "crawl" };
    return { severity: "info", category: "crawl" };
  }
  if (code.startsWith("fetch_")) return { severity: "medium", category: "crawl" };
  return DEFAULT_META;
}

/** i18n key for a finding code. Status and fetch codes share one text each; unknown codes get a fallback. */
export function messageKeyFor(code: string): string {
  if (FINDING_META[code] !== undefined) return `audit.finding.${code}`;
  if (/^http_status_\d{3}$/.test(code)) return "audit.finding.http_status";
  if (code.startsWith("fetch_")) return "audit.finding.fetch_failed";
  return "audit.finding.unknown";
}

export interface FindingRow {
  url: string;
  code: string;
}

export interface ReportGroup {
  code: string;
  severity: Severity;
  category: Category;
  area: Area;
  /** Distinct pages with this finding. */
  pages: number;
  /** i18n key for the user text. */
  messageKey: string;
  sampleUrls: string[];
}

export interface AuditReport {
  pagesWithFindings: number;
  /** Distinct pages with at least one high-severity finding (severity labels are provisional). */
  pagesWithHigh: number;
  totalFindings: number;
  bySeverity: Record<Severity, number>;
  groups: ReportGroup[];
  /** Always true until the owner confirms the labels. */
  severityProvisional: boolean;
}

const RANK: Record<Severity, number> = { high: 0, medium: 1, low: 2, info: 3 };

export function buildAuditReport(
  findings: readonly FindingRow[],
  options: { sampleSize: number },
): AuditReport {
  const sample = Math.max(0, Math.floor(options.sampleSize));
  const byCode = new Map<string, Set<string>>();
  const allPages = new Set<string>();
  const highPages = new Set<string>();
  for (const f of findings) {
    let set = byCode.get(f.code);
    if (set === undefined) {
      set = new Set();
      byCode.set(f.code, set);
    }
    set.add(f.url);
    allPages.add(f.url);
  }
  const bySeverity: Record<Severity, number> = { high: 0, medium: 0, low: 0, info: 0 };
  const groups: ReportGroup[] = [];
  for (const [code, urls] of byCode) {
    const meta = metaFor(code);
    bySeverity[meta.severity] += urls.size;
    if (meta.severity === "high") for (const u of urls) highPages.add(u);
    groups.push({
      code,
      severity: meta.severity,
      category: meta.category,
      area: areaFor(code),
      pages: urls.size,
      messageKey: messageKeyFor(code),
      sampleUrls: [...urls].sort().slice(0, sample),
    });
  }
  groups.sort(
    (a, b) =>
      RANK[a.severity] - RANK[b.severity] || b.pages - a.pages || a.code.localeCompare(b.code),
  );
  return {
    pagesWithFindings: allPages.size,
    pagesWithHigh: highPages.size,
    totalFindings: findings.length,
    bySeverity,
    groups,
    severityProvisional: SEVERITY_PROVISIONAL,
  };
}
