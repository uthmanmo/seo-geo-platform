// ADR-016 slice 5: pure helpers that turn engine samples into what the customer sees: how many answers
// mention the target, and the source links. No network, no engine name, nothing stored here.

import type { AnswerSample } from "./types.ts";

export interface SourceLink {
  url: string;
  title?: string;
}

const MAX_LINKS = 20;
const MARKS = /[\u064B-\u065F\u0670\u0640]/g;

function norm(text: string): string {
  return text.normalize("NFKC").replace(MARKS, "").toLowerCase();
}

function hostOf(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:"
      ? u.hostname.toLowerCase().replace(/^www\./, "")
      : null;
  } catch {
    return null;
  }
}

/** A target that looks like a domain (a dot, no spaces) also matches the host of a cited link. */
function domainOf(target: string): string | null {
  const t = target.trim().toLowerCase();
  if (/\s/.test(t) || !t.includes(".")) return null;
  const host = hostOf(t.includes("://") ? t : `https://${t}`);
  return host;
}

/** Number of samples whose answer text or cited links mention the target (brand name or domain). */
export function countMentions(samples: readonly AnswerSample[], target: string): number {
  const needle = norm(target.trim());
  if (needle.length === 0) return 0;
  const domain = domainOf(target);
  let n = 0;
  for (const s of samples) {
    const inText = norm(s.text).includes(needle);
    const inLinks =
      domain !== null &&
      [...s.citations.map((c) => c.url), ...s.sources].some((u) => {
        const h = hostOf(u);
        return h !== null && (h === domain || h.endsWith(`.${domain}`));
      });
    if (inText || inLinks) n += 1;
  }
  return n;
}

/** Cited and consulted http(s) links, once each, cited ones first, at most 20. Other schemes are dropped. */
export function collectSourceLinks(samples: readonly AnswerSample[]): SourceLink[] {
  const seen = new Set<string>();
  const out: SourceLink[] = [];
  const add = (url: string, title?: string): void => {
    if (out.length >= MAX_LINKS || hostOf(url) === null || seen.has(url)) return;
    seen.add(url);
    const t = title?.trim();
    out.push(t === undefined || t === "" ? { url } : { url, title: t.slice(0, 200) });
  };
  for (const s of samples) for (const c of s.citations) add(c.url, c.title);
  for (const s of samples) for (const u of s.sources) add(u);
  return out;
}
