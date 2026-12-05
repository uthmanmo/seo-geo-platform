// Z3.6: on-page AEO facts (C1 first slice). Pure: takes an HTML string, no network, no LLM.
// It reads h2/h3 headings, decides which are questions (English and Arabic question words or a
// question mark), and for each question heading reads what follows: a paragraph, a list, a table,
// or nothing before the next heading. The word count of the first answer paragraph is REPORTED as a
// number. There is no ideal range here and no score: the range is an open product decision (it
// needs real snippet data, TO VERIFY). Findings state facts only.

import { scan, type Tag } from "./html-audit.ts";

export const AEO_LIMITS = { maxHeadings: 200 } as const;

const EN_Q =
  /^(what|how|why|when|where|who|whom|whose|which|can|could|does|do|did|is|are|was|were|should|will|would)\b/i;
const AR_Q = ["ما", "ماذا", "كيف", "لماذا", "هل", "متى", "أين", "اين", "كم", "من", "أي", "اي"];

export function isQuestionText(text: string): boolean {
  const t = text.replace(/\s+/g, " ").trim();
  if (t === "") return false;
  if (/[?؟]\s*$/.test(t)) return true;
  if (EN_Q.test(t)) return true;
  const first = t.split(" ")[0] ?? "";
  return AR_Q.includes(first);
}

export type AnswerKind = "paragraph" | "list" | "table" | "none";

export interface QuestionHeading {
  text: string;
  answer: AnswerKind;
  /** Words in the first paragraph answer, else null. */
  answerWords: number | null;
}

export interface AeoFacts {
  headings: number;
  questionHeadings: QuestionHeading[];
}

const words = (s: string): number => (s.match(/[\p{L}\p{N}]+/gu) ?? []).length;
const strip = (s: string): string =>
  s
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();

export function extractAeoFacts(html: string): AeoFacts {
  const { tags } = scan(html);
  const isH = (t: Tag): boolean => t.name === "h2" || t.name === "h3";
  const isAnyH = (t: Tag): boolean => /^h[1-6]$/.test(t.name);
  const facts: AeoFacts = { headings: 0, questionHeadings: [] };
  const lower = html.toLowerCase();
  for (let i = 0; i < tags.length && facts.headings < AEO_LIMITS.maxHeadings; i += 1) {
    const h = tags[i];
    if (h === undefined || h.closing || !isH(h)) continue;
    facts.headings += 1;
    const closeAt = lower.indexOf(`</${h.name}`, h.end);
    const text = strip(
      html.slice(h.end, closeAt < 0 ? Math.min(html.length, h.end + 500) : closeAt),
    );
    if (!isQuestionText(text)) continue;
    // First content tag after the heading.
    let answer: AnswerKind = "none";
    let answerWords: number | null = null;
    for (let j = i + 1; j < tags.length; j += 1) {
      const t = tags[j];
      if (t === undefined || t.closing) continue;
      if (isAnyH(t)) break;
      if (t.name === "p") {
        const end = lower.indexOf("</p", t.end);
        const n = words(
          strip(html.slice(t.end, end < 0 ? Math.min(html.length, t.end + 5000) : end)),
        );
        if (n === 0) continue; // empty paragraph, keep looking
        answer = "paragraph";
        answerWords = n;
        break;
      }
      if (t.name === "ul" || t.name === "ol") {
        answer = "list";
        break;
      }
      if (t.name === "table") {
        answer = "table";
        break;
      }
    }
    facts.questionHeadings.push({ text: text.slice(0, 120), answer, answerWords });
  }
  return facts;
}

export type AeoFindingCode = "aeo_no_question_headings" | "aeo_question_no_answer";

export interface AeoFinding {
  code: AeoFindingCode;
  detail?: string;
}

export function auditAeo(html: string): AeoFinding[] {
  const f = extractAeoFacts(html);
  const out: AeoFinding[] = [];
  if (f.headings > 0 && f.questionHeadings.length === 0)
    out.push({ code: "aeo_no_question_headings" });
  for (const q of f.questionHeadings) {
    if (q.answer === "none")
      out.push({ code: "aeo_question_no_answer", detail: q.text.slice(0, 60) });
  }
  return out;
}
