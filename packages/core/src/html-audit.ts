// Z2.2: on-page HTML checks. Pure: takes an HTML string, returns facts and findings. No network.
// The tokenizer is deliberately small and bounded (input bytes, tag count, attribute length). It is
// not a full HTML5 parser: it skips comments, script, style and template content, reads head and
// body tags, and ignores anything it cannot read. Findings state facts (missing, empty, duplicated,
// invalid). They do not score and they do not use length thresholds: no number here is invented.

import { auditChunks, type ChunkFindingCode } from "./chunk-facts.ts";
import { auditVoice, type VoiceFindingCode } from "./voice-readiness.ts";
import { auditEeat, type EeatFindingCode } from "./eeat-signals.ts";
import { auditAeo, type AeoFindingCode } from "./aeo-onpage.ts";
import { noContentWithoutJs } from "./geo-readiness.ts";
import { auditStructuredData, type StructuredFindingCode } from "./structured-data.js";

export const HTML_LIMITS = { maxBytes: 2_000_000, maxTags: 50_000, maxAttrChars: 4_000 } as const;

export interface Tag {
  name: string;
  attrs: Record<string, string>;
  closing: boolean;
  /** Offset just after the tag. */
  end: number;
}

const decodeEntities = (s: string): string =>
  s
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d{1,6});/g, (_m, n: string) => {
      const c = Number(n);
      return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : "";
    });

const collapse = (s: string): string => decodeEntities(s).replace(/\s+/g, " ").trim();

function parseAttrs(src: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    const name = (m[1] ?? "").toLowerCase();
    if (name === "" || name in attrs) continue; // first one wins, as in HTML
    const v = m[2] ?? m[3] ?? m[4] ?? "";
    attrs[name] = v.length > HTML_LIMITS.maxAttrChars ? v.slice(0, HTML_LIMITS.maxAttrChars) : v;
  }
  return attrs;
}

export class HtmlLimitError extends Error {}

/** Walk tags in order. Text between tags is passed for title and headings. */
export function scan(html: string): { tags: Tag[]; text: (from: number, to: number) => string } {
  if (Buffer.byteLength(html, "utf8") > HTML_LIMITS.maxBytes)
    throw new HtmlLimitError("html too large");
  const tags: Tag[] = [];
  const re = /<!--[\s\S]*?(?:-->|$)|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    if (m[2] === undefined) continue; // a comment
    const name = m[2].toLowerCase();
    const closing = m[1] === "/";
    tags.push({ name, attrs: closing ? {} : parseAttrs(m[3] ?? ""), closing, end: re.lastIndex });
    if (tags.length > HTML_LIMITS.maxTags) throw new HtmlLimitError("too many tags");
    if (!closing && (name === "script" || name === "style" || name === "template")) {
      const close = html.toLowerCase().indexOf(`</${name}`, re.lastIndex);
      re.lastIndex = close < 0 ? html.length : close;
    }
  }
  return {
    tags,
    text: (from, to) => html.slice(from, to).replace(/<[^>]*>/g, ""),
  };
}

export interface PageFacts {
  titles: string[];
  metaDescriptions: string[];
  robotsMeta: string[];
  canonicals: string[];
  hreflangs: { lang: string; href: string }[];
  h1: string[];
  headingLevels: number[];
  htmlLang: string | null;
  viewport: string | null;
}

export function extractFacts(html: string): PageFacts {
  const { tags } = scan(html);
  const f: PageFacts = {
    titles: [],
    metaDescriptions: [],
    robotsMeta: [],
    canonicals: [],
    hreflangs: [],
    h1: [],
    headingLevels: [],
    htmlLang: null,
    viewport: null,
  };
  const lower = html.toLowerCase();
  // Text of an element is read from the raw source between its open and close tag.
  const textAfter = (tag: Tag, name: string): string => {
    const close = lower.indexOf(`</${name}`, tag.end);
    return collapse(
      html
        .slice(tag.end, close < 0 ? Math.min(html.length, tag.end + 2000) : close)
        .replace(/<[^>]*>/g, ""),
    );
  };
  let inHead = true;
  for (const t of tags) {
    if (t.closing) {
      if (t.name === "head") inHead = false;
      continue;
    }
    if (t.name === "body") inHead = false;
    if (t.name === "html" && f.htmlLang === null && t.attrs.lang !== undefined)
      f.htmlLang = collapse(t.attrs.lang);
    else if (t.name === "title" && inHead) f.titles.push(textAfter(t, "title"));
    else if (t.name === "meta") {
      const n = (t.attrs.name ?? "").toLowerCase();
      const c = collapse(t.attrs.content ?? "");
      if (n === "description") f.metaDescriptions.push(c);
      else if (n === "robots" || n === "googlebot") f.robotsMeta.push(c.toLowerCase());
      else if (n === "viewport" && f.viewport === null) f.viewport = c;
    } else if (t.name === "link") {
      const rel = (t.attrs.rel ?? "").toLowerCase().split(/\s+/);
      if (rel.includes("canonical")) f.canonicals.push((t.attrs.href ?? "").trim());
      else if (rel.includes("alternate") && t.attrs.hreflang !== undefined) {
        f.hreflangs.push({ lang: t.attrs.hreflang.trim(), href: (t.attrs.href ?? "").trim() });
      }
    } else if (/^h[1-6]$/.test(t.name)) {
      const level = Number(t.name.slice(1));
      f.headingLevels.push(level);
      if (level === 1) f.h1.push(textAfter(t, t.name));
    }
  }
  return f;
}

export type FindingCode =
  | "title_missing"
  | "title_empty"
  | "title_multiple"
  | "description_missing"
  | "description_empty"
  | "description_multiple"
  | "canonical_missing"
  | "canonical_multiple"
  | "canonical_invalid"
  | "canonical_other_origin"
  | "h1_missing"
  | "h1_multiple"
  | "heading_skip"
  | "noindex"
  | "html_lang_missing"
  | "viewport_missing"
  | "hreflang_invalid"
  | "hreflang_duplicate"
  | "hreflang_no_self"
  | "hreflang_no_x_default"
  | "nojs_no_content"
  | AeoFindingCode
  | EeatFindingCode
  | VoiceFindingCode
  | ChunkFindingCode
  | StructuredFindingCode;

export interface Finding {
  code: FindingCode;
  /** Facts only, short, no markup. */
  detail?: string;
}

/** Shape check only (RFC 5646 subset): language, optional script and region; or x-default. */
export const HREFLANG_PATTERN = /^(x-default|[a-zA-Z]{2,3}(-[a-zA-Z]{4})?(-([a-zA-Z]{2}|\d{3}))?)$/;

export function auditHtml(
  html: string,
  pageUrl: string,
): { facts: PageFacts; findings: Finding[] } {
  const facts = extractFacts(html);
  const out: Finding[] = [];
  const add = (code: FindingCode, detail?: string): void => {
    out.push(detail === undefined ? { code } : { code, detail });
  };
  if (facts.titles.length === 0) add("title_missing");
  else {
    if (facts.titles.every((t) => t === "")) add("title_empty");
    if (facts.titles.length > 1) add("title_multiple", String(facts.titles.length));
  }
  if (facts.metaDescriptions.length === 0) add("description_missing");
  else {
    if (facts.metaDescriptions.every((t) => t === "")) add("description_empty");
    if (facts.metaDescriptions.length > 1)
      add("description_multiple", String(facts.metaDescriptions.length));
  }
  if (facts.canonicals.length === 0) add("canonical_missing");
  else {
    if (facts.canonicals.length > 1) add("canonical_multiple", String(facts.canonicals.length));
    const first = facts.canonicals[0] ?? "";
    let u: URL | null;
    try {
      u = first === "" ? null : new URL(first, pageUrl);
    } catch {
      u = null;
    }
    if (u === null || (u.protocol !== "https:" && u.protocol !== "http:")) add("canonical_invalid");
    else if (u.origin !== new URL(pageUrl).origin) add("canonical_other_origin", u.origin);
  }
  if (facts.h1.length === 0) add("h1_missing");
  else if (facts.h1.length > 1) add("h1_multiple", String(facts.h1.length));
  for (let i = 1; i < facts.headingLevels.length; i += 1) {
    const prev = facts.headingLevels[i - 1] ?? 0;
    const cur = facts.headingLevels[i] ?? 0;
    if (cur > prev + 1) {
      add("heading_skip", `h${String(prev)} to h${String(cur)}`);
      break;
    }
  }
  if (facts.robotsMeta.some((v) => v.split(/[\s,]+/).some((d) => d === "noindex" || d === "none")))
    add("noindex");
  if (facts.htmlLang === null || facts.htmlLang === "") add("html_lang_missing");
  if (facts.viewport === null) add("viewport_missing");
  if (facts.hreflangs.length > 0) {
    const seen = new Set<string>();
    for (const h of facts.hreflangs) {
      if (!HREFLANG_PATTERN.test(h.lang)) add("hreflang_invalid", h.lang.slice(0, 20));
      const key = h.lang.toLowerCase();
      if (seen.has(key)) add("hreflang_duplicate", key);
      seen.add(key);
    }
    const here = new URL(pageUrl).href;
    const selfLinked = facts.hreflangs.some((h) => {
      try {
        return new URL(h.href, pageUrl).href === here;
      } catch {
        return false;
      }
    });
    if (!selfLinked) add("hreflang_no_self");
    if (!seen.has("x-default")) add("hreflang_no_x_default");
  }
  if (noContentWithoutJs(html)) add("nojs_no_content");
  for (const f of auditAeo(html)) out.push(f);
  for (const f of auditEeat(html, pageUrl)) out.push(f);
  for (const f of auditVoice(html)) out.push(f);
  for (const f of auditChunks(html)) out.push(f);
  for (const f of auditStructuredData(html)) out.push(f);
  return { facts, findings: out };
}

/** href values of <a> tags in document order (raw, not resolved). Bounded by the scan limits. */
export function extractLinks(html: string): string[] {
  const out: string[] = [];
  for (const t of scan(html).tags) {
    if (t.closing || t.name !== "a") continue;
    const href = decodeEntities(t.attrs.href ?? "").trim();
    if (href !== "" && !href.startsWith("#")) out.push(href);
  }
  return out;
}
