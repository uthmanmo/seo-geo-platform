// ADR-016 slice 2: mention detection in AI answers. Pure code, no LLM, no network, no clock.
// Input is plain records shaped like an answer sample (text, citations, sources), so the same code
// runs on fixtures today and on stored provider answers later. Nothing here is invented: a sample
// that did not return is counted as "not returned", never as "not mentioned".
import { normalizeSourceUrl } from "./citation-gaps.js";

export interface MentionTarget {
  /** Names the site is known by, in any script (for example "Rasad" and "رصد"). Names under 2 characters are ignored. */
  brandNames: readonly string[];
  /** Hosts the site owns (for example "example-store.test"). A subdomain counts, a look-alike host does not. */
  domains: readonly string[];
}

export interface MentionSampleInput {
  text: string;
  /** Cited in the answer text. */
  citations: readonly { url: string }[];
  /** Every URL the engine consulted. */
  sources: readonly string[];
}

export interface SampleMention {
  /** A brand name appears in the answer text. */
  nameInText: boolean;
  /** A site host appears in the answer text (written out or inside a link). */
  domainInText: boolean;
  /** A site URL is cited in the answer. */
  cited: boolean;
  /** A site URL is among the sources the engine consulted. */
  listed: boolean;
  /** The brand is mentioned: by name or domain in the text, or cited. Consulted-only (listed) does not count. */
  mentioned: boolean;
  /** Which brand names matched, as given by the caller, in the caller's order. */
  matchedNames: string[];
}

const ARABIC_DIACRITICS = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const TATWEEL = /\u0640/g;

const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";
const EXT_ARABIC_INDIC = "۰۱۲۳۴۵۶۷۸۹";

/** Lower-case, NFKC, no diacritics or tatweel, alef and ya variants folded, digits to ASCII, whitespace collapsed. */
export function normalizeForMatch(input: string): string {
  let s = input.normalize("NFKC").toLowerCase();
  s = s.replace(ARABIC_DIACRITICS, "").replace(TATWEEL, "");
  s = s.replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي");
  s = s.replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC.indexOf(d)));
  s = s.replace(/[۰-۹]/g, (d) => String(EXT_ARABIC_INDIC.indexOf(d)));
  return s.replace(/\s+/g, " ").trim();
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const ARABIC_LETTER = /^[\u0600-\u06FF]/;
// A single attached prefix is common in Arabic (و، ف، ب، ل، ك) and so is "ال". Allowed only before an
// Arabic-script name. This is a deliberate trade: it finds "في رصد" and "وبرصد", and it can also match
// a longer word that happens to start with one of these letters plus the name.
const ARABIC_PREFIX = "(?:[وفبلك]?(?:ال)?)";
const BOUNDARY_BEFORE = "(?<![\\p{L}\\p{N}\\p{M}])";
const BOUNDARY_AFTER = "(?![\\p{L}\\p{N}\\p{M}])";

function nameRegex(normalizedName: string): RegExp {
  const body = escapeRe(normalizedName).replace(/ /g, "\\s+");
  const prefix = ARABIC_LETTER.test(normalizedName) ? ARABIC_PREFIX : "";
  return new RegExp(`${BOUNDARY_BEFORE}${prefix}${body}${BOUNDARY_AFTER}`, "u");
}

function hostRegex(host: string): RegExp {
  // A host is not "inside" a longer host name: no letter, digit or dot-label directly before it,
  // except "www." and a scheme or slash. Subdomains of it are matched by the optional label part.
  return new RegExp(
    `(?<![\\p{L}\\p{N}\\p{M}-])(?:[a-z0-9-]+\\.)*${escapeRe(host)}${BOUNDARY_AFTER}(?!-)(?!\\.[\\p{L}\\p{N}])`,
    "u",
  );
}

function cleanHost(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "");
}

function hostMatches(urlHost: string, siteHost: string): boolean {
  return urlHost === siteHost || urlHost.endsWith(`.${siteHost}`);
}

export function detectMentions(target: MentionTarget, sample: MentionSampleInput): SampleMention {
  const text = normalizeForMatch(sample.text);
  const names = target.brandNames
    .map((n) => ({ raw: n, norm: normalizeForMatch(n) }))
    .filter((n) => n.norm.length >= 2);
  const matchedNames = names.filter((n) => nameRegex(n.norm).test(text)).map((n) => n.raw);

  const hosts = [...new Set(target.domains.map(cleanHost).filter((h) => h.includes(".")))];
  const domainInText = hosts.some((h) => hostRegex(h).test(text));

  const urlIsSite = (url: string): boolean => {
    const n = normalizeSourceUrl(url);
    return n !== null && hosts.some((h) => hostMatches(n.host, h));
  };
  const cited = sample.citations.some((c) => urlIsSite(c.url));
  const listed = sample.sources.some((u) => urlIsSite(u));

  const nameInText = matchedNames.length > 0;
  return {
    nameInText,
    domainInText,
    cited,
    listed,
    mentioned: nameInText || domainInText || cited,
    matchedNames,
  };
}

export interface MentionSummary {
  /** Samples asked for (3 for a manual Check, 1 for a tracked run). */
  requested: number;
  /** Samples that came back. Failed or missing samples are not counted as "not mentioned". */
  returned: number;
  mentionedIn: number;
  citedIn: number;
  listedIn: number;
  /**
   * "no_data" when nothing returned; "partial" when fewer returned than requested;
   * "complete" otherwise. A rate is only meaningful when complete (never a percentage from fewer samples).
   */
  state: "no_data" | "partial" | "complete";
}

export function summarizeMentions(
  requested: number,
  results: readonly SampleMention[],
): MentionSummary {
  if (!Number.isInteger(requested) || requested < 1) throw new RangeError("requested must be >= 1");
  if (results.length > requested) throw new RangeError("more results than requested samples");
  const count = (f: (r: SampleMention) => boolean): number => results.filter(f).length;
  return {
    requested,
    returned: results.length,
    mentionedIn: count((r) => r.mentioned),
    citedIn: count((r) => r.cited),
    listedIn: count((r) => r.listed),
    state: results.length === 0 ? "no_data" : results.length < requested ? "partial" : "complete",
  };
}
