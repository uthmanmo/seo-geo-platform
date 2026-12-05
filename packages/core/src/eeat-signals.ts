// Z3.8 (C8): supporting trust signals, as facts. Pure: takes HTML and the page URL, no network.
// This is NOT an E-E-A-T score and nothing here says Google ranks by it. It reports what is
// visible: an author on an article, a publish date and whether the page and its JSON-LD agree, and
// on the home page whether About, Contact and policy links exist. HTTPS is reported from the URL.
// Article pages are those with an Article-type JSON-LD node or og:type article. Link words are a
// provisional list (English and Arabic) and the Arabic needs native review.

import { jsonLdNodes, nodeTypes } from "./structured-data.ts";

export type EeatFindingCode =
  | "eeat_not_https"
  | "eeat_no_author"
  | "eeat_no_date"
  | "eeat_date_mismatch"
  | "eeat_no_modified_date"
  | "eeat_no_about_link"
  | "eeat_no_contact_link"
  | "eeat_no_policy_link";

export interface EeatFinding {
  code: EeatFindingCode;
  detail?: string;
}

const ARTICLE_TYPES = new Set(["Article", "NewsArticle", "BlogPosting"]);
const WORDS = {
  about: ["about", "من نحن", "عن الشركة", "عنا", "نبذة"],
  contact: ["contact", "اتصل", "تواصل"],
  policy: ["privacy", "terms", "policy", "الخصوصية", "الشروط", "سياسة"],
} as const;

const metaContent = (html: string, attr: "name" | "property", value: string): string[] => {
  const out: string[] = [];
  const re = /<meta\b([^>]*)>/gi;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = re.exec(html)) !== null && n < 500) {
    n += 1;
    const a = m[1] ?? "";
    const key = new RegExp(`${attr}\\s*=\\s*["']${value}["']`, "i");
    if (!key.test(a)) continue;
    const c = /content\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(a);
    const v = (c?.[1] ?? c?.[2] ?? "").trim();
    if (v !== "") out.push(v);
  }
  return out;
};

const day = (v: string): string | null => {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(v.trim());
  return m === null ? null : (m[1] ?? null);
};

interface Anchor {
  href: string;
  text: string;
}
function anchors(html: string): Anchor[] {
  const out: Anchor[] = [];
  const re = /<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null && out.length < 2000) {
    const h = /href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(m[1] ?? "");
    out.push({
      href: (h?.[1] ?? h?.[2] ?? h?.[3] ?? "").toLowerCase(),
      text: (m[2] ?? "")
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase(),
    });
  }
  return out;
}

const hasLink = (list: Anchor[], words: readonly string[]): boolean =>
  list.some((a) => words.some((w) => a.text.includes(w) || a.href.includes(w)));

export function auditEeat(html: string, pageUrl: string): EeatFinding[] {
  const out: EeatFinding[] = [];
  let u: URL;
  try {
    u = new URL(pageUrl);
  } catch {
    return out;
  }
  if (u.protocol !== "https:") out.push({ code: "eeat_not_https" });

  const nodes = jsonLdNodes(html);
  const article = nodes.filter((n) => nodeTypes(n).some((t) => ARTICLE_TYPES.has(t)));
  const isArticle =
    article.length > 0 || metaContent(html, "property", "og:type").includes("article");
  if (isArticle) {
    const hasAuthor =
      article.some((n) => n.author !== undefined && n.author !== null && n.author !== "") ||
      metaContent(html, "name", "author").length > 0 ||
      /rel\s*=\s*["'][^"']*\bauthor\b/i.test(html) ||
      /itemprop\s*=\s*["']author["']/i.test(html) ||
      /class\s*=\s*["'][^"']*\b(byline|author)\b/i.test(html);
    if (!hasAuthor) out.push({ code: "eeat_no_author" });

    const ld = article
      .map((n) => (typeof n.datePublished === "string" ? day(n.datePublished) : null))
      .filter((d): d is string => d !== null);
    const meta = metaContent(html, "property", "article:published_time")
      .map(day)
      .filter((d): d is string => d !== null);
    const timeTags: string[] = [];
    const tre = /<time\b[^>]*datetime\s*=\s*["']([^"']+)["']/gi;
    let m: RegExpExecArray | null;
    while ((m = tre.exec(html)) !== null && timeTags.length < 50) {
      const d = day(m[1] ?? "");
      if (d !== null) timeTags.push(d);
    }
    const visible = [...meta, ...timeTags];
    const hasModified =
      article.some((n) => typeof n.dateModified === "string" && day(n.dateModified) !== null) ||
      metaContent(html, "property", "article:modified_time").length > 0 ||
      metaContent(html, "property", "og:updated_time").length > 0;
    if (!hasModified) out.push({ code: "eeat_no_modified_date" });
    const first = ld[0];
    const shown = visible[0];
    if (first === undefined && shown === undefined) out.push({ code: "eeat_no_date" });
    else if (first !== undefined && shown !== undefined && !visible.includes(first))
      out.push({ code: "eeat_date_mismatch", detail: `${first} vs ${shown}` });
  }

  // Site-level links are judged on the home page only, so every page is not flagged.
  if (u.pathname === "/") {
    const list = anchors(html);
    if (!hasLink(list, WORDS.about)) out.push({ code: "eeat_no_about_link" });
    if (!hasLink(list, WORDS.contact)) out.push({ code: "eeat_no_contact_link" });
    if (!hasLink(list, WORDS.policy)) out.push({ code: "eeat_no_policy_link" });
  }
  return out;
}
