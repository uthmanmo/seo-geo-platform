import { z } from "zod";

const LIMIT = 1000;
const BYTE_LIMIT = 2_000_000;
const validDate = z.iso.date();
interface AuditEvidence {
  source: "audit";
  status: number;
  redirected: boolean;
  indexability: "allowed" | "noindex" | "disallowed" | "unknown";
  canonical: string | null;
}
interface ImportEvidence {
  source: "import";
  reviewedAndIntended: boolean;
}
interface Candidate {
  url: string;
  trustedContentModifiedDate?: string;
  evidence: AuditEvidence | ImportEvidence;
}
const xml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c] ?? c,
  );

function exactUrl(raw: string, host: string) {
  // A URL parser can preserve a bare percent. Accept only complete hex escapes in the input.
  if (
    !raw.startsWith(`https://${host}/`) ||
    raw.length >= 2048 ||
    /\s/.test(raw) ||
    /%(?![0-9a-f]{2})/i.test(raw)
  )
    return null;
  try {
    const u = new URL(raw);
    if (
      u.hostname !== host ||
      u.username ||
      u.password ||
      u.port ||
      u.hash ||
      u.href.length >= 2048 ||
      /(?:^|\/)\.{1,2}(?:\/|$)/.test(u.pathname)
    )
      return null;
    // Permit only the URL serializer's UTF-8 escaping, not normalization such as removing dot segments.
    const encoded = raw.replace(/[^\x20-\x7e]/gu, (c) => encodeURIComponent(c));
    return u.href === encoded ? u.href : null;
  } catch {
    return null;
  }
}

/** Verified customer-site fixture only. No URL requests, file publication, XML import or submission. */
export function buildCustomerSitemapFixture(input: {
  verifiedHost: string;
  candidates: readonly Candidate[];
}) {
  if (
    !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(
      input.verifiedHost,
    )
  )
    return { status: "invalid_host" } as const;
  if (input.candidates.length > LIMIT) return { status: "over_limit" } as const;
  const counts = {
    invalid_url: 0,
    non_indexable: 0,
    unconfirmed_canonical: 0,
    review_required: 0,
    duplicate: 0,
  };
  const rows = new Map<string, { date: string | null; source: "audit" | "unverified_import" }>();
  const conflictedDates = new Set<string>();
  const prepared = input.candidates.map((candidate) => ({
    candidate,
    url: exactUrl(candidate.url, input.verifiedHost),
  }));
  const auditExclusions = new Map<string, "non_indexable" | "unconfirmed_canonical">();
  for (const {
    candidate: { evidence },
    url,
  } of prepared) {
    if (!url || evidence.source !== "audit") continue;
    if (evidence.status !== 200 || evidence.redirected || evidence.indexability !== "allowed")
      auditExclusions.set(url, "non_indexable");
    else if (
      auditExclusions.get(url) !== "non_indexable" &&
      (!evidence.canonical || exactUrl(evidence.canonical, input.verifiedHost) !== url)
    )
      auditExclusions.set(url, "unconfirmed_canonical");
  }
  for (const { candidate, url } of prepared) {
    if (!url) {
      counts.invalid_url++;
      continue;
    }
    const blocked = auditExclusions.get(url);
    if (blocked) {
      counts[blocked]++;
      continue;
    }
    const evidence = candidate.evidence;
    if (evidence.source === "import" && !evidence.reviewedAndIntended) {
      counts.review_required++;
      continue;
    }
    const isTrustedDate =
      evidence.source === "audit" &&
      validDate.safeParse(candidate.trustedContentModifiedDate).success;
    const date = isTrustedDate ? (candidate.trustedContentModifiedDate ?? null) : null;
    const prev = rows.get(url);
    if (prev) {
      counts.duplicate++;
      if (prev.date && date && prev.date !== date) conflictedDates.add(url);
      if (evidence.source === "audit") {
        prev.source = "audit";
        prev.date = prev.date ?? date;
      }
      continue;
    }
    rows.set(url, { date, source: evidence.source === "audit" ? "audit" : "unverified_import" });
  }
  const items = [...rows]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([url, entry]) => ({
      url,
      source: entry.source,
      lastmod: conflictedDates.has(url) ? null : entry.date,
    }));
  const preview = { total: items.length, excluded: counts, items };
  if (!items.length) return { status: "no_eligible_urls", preview } as const;
  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...items.map(
      ({ url, lastmod }) =>
        `  <url><loc>${xml(url)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`,
    ),
    "</urlset>",
    "",
  ].join("\n");
  if (Buffer.byteLength(body, "utf8") > BYTE_LIMIT) return { status: "over_limit" } as const;
  return {
    status: "ready",
    filename: "sitemap.xml",
    contentType: "application/xml; charset=utf-8",
    xml: body,
    preview,
    submission: "manual_only",
  } as const;
}
