// Z3.11 (B5.4): chunkability facts. Pure: HTML in, no network, no LLM. A page is split at h2/h3
// headings and each section reports its word count and whether it holds a list or table. The
// numbers are REPORTED, not judged: there is no "good length" and no score, because the range is an
// open decision (TO VERIFY with real data). The only finding is structural and needs no number: a
// page with paragraphs and no h2/h3 at all has nothing to split on.

import { scan } from "./html-audit.ts";

export const CHUNK_LIMITS = { maxSections: 200 } as const;

export interface Section {
  /** Heading text, or null for the text before the first heading. */
  heading: string | null;
  words: number;
  hasList: boolean;
  hasTable: boolean;
}

export interface ChunkFacts {
  paragraphs: number;
  sections: Section[];
}

const words = (s: string): number => (s.match(/[\p{L}\p{N}]+/gu) ?? []).length;
const textOf = (html: string): string =>
  html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|template|noscript)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

export function extractChunkFacts(html: string): ChunkFacts {
  const { tags } = scan(html);
  const heads = tags.filter((t) => !t.closing && (t.name === "h2" || t.name === "h3"));
  const body = /<body\b[^>]*>/i.exec(html);
  const start = body === null ? 0 : body.index + body[0].length;
  const lower = html.toLowerCase();
  const facts: ChunkFacts = {
    paragraphs: tags.filter((t) => !t.closing && t.name === "p").length,
    sections: [],
  };
  // Boundaries: offset of each heading's open tag start is not kept by scan, so cut after the
  // previous heading's close tag and before the next heading's open tag text.
  let cursor = start;
  let current: string | null = null;
  const push = (end: number): void => {
    const chunk = html.slice(cursor, end);
    const w = words(textOf(chunk));
    if (current === null && w === 0) return;
    if (facts.sections.length >= CHUNK_LIMITS.maxSections) return;
    facts.sections.push({
      heading: current,
      words: w,
      hasList: /<(ul|ol)\b/i.test(chunk),
      hasTable: /<table\b/i.test(chunk),
    });
  };
  for (const h of heads) {
    const openAt = lower.lastIndexOf(`<${h.name}`, h.end);
    if (openAt < cursor) continue;
    push(openAt);
    const closeAt = lower.indexOf(`</${h.name}`, h.end);
    current = textOf(
      html.slice(h.end, closeAt < 0 ? Math.min(html.length, h.end + 500) : closeAt),
    ).slice(0, 120);
    cursor = closeAt < 0 ? h.end : closeAt;
  }
  push(html.length);
  return facts;
}

export type ChunkFindingCode = "chunk_no_subheadings";

export function auditChunks(html: string): { code: ChunkFindingCode }[] {
  const f = extractChunkFacts(html);
  const hasHeading = f.sections.some((s) => s.heading !== null);
  return f.paragraphs > 0 && !hasHeading ? [{ code: "chunk_no_subheadings" }] : [];
}
