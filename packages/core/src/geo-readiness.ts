// Z3.5: GEO readiness checks (B5), crawler-only. Pure: no network, no LLM call.
//  1. AI crawler access: which known AI user-agent tokens a site's robots.txt blocks from the home
//     page. A block is reported as a fact with a neutral label. Whether to open or keep it closed is
//     the site owner's business and rights decision, so the finding is info level and never says
//     that opening access raises mentions in AI answers.
//  2. No-JavaScript readability: the first HTML has no visible words but does load scripts.
//
// AI_CRAWLERS is data. Names and what each one does are NOT checked against each provider's current
// documentation (TO VERIFY); the table says who proposed it. Replace it in one place.

import { isAllowed, parseRobots } from "./crawl-plan.ts";

export const AI_CRAWLERS_META = {
  version: "z3.5-0",
  setBy: "assistant_proposal",
  verifiedAgainstProviderDocs: false, // TO VERIFY
} as const;

/** robots.txt product tokens of AI-related crawlers. Provisional list. */
export const AI_CRAWLERS: readonly string[] = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "PerplexityBot",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
];

export interface CrawlerAccess {
  token: string;
  /** A group in robots.txt names this token. */
  named: boolean;
  /** The home page is allowed for this token under the applicable group. */
  homeAllowed: boolean;
}

const namedIn = (body: string, token: string): boolean => {
  const t = token.toLowerCase();
  return body
    .replace(/^\uFEFF/, "")
    .split(/\r\n|\n|\r/)
    .some((raw) => {
      const m = /^\s*user-agent\s*:\s*(.*?)\s*(?:#.*)?$/i.exec(raw);
      return m !== null && (m[1] ?? "").toLowerCase() === t;
    });
};

/** Access per known AI crawler, from a robots.txt body and the site's home URL. */
export function aiCrawlerAccess(
  robotsBody: string,
  homeUrl: string,
  tokens: readonly string[] = AI_CRAWLERS,
): CrawlerAccess[] {
  return tokens.map((token) => ({
    token,
    named: namedIn(robotsBody, token),
    homeAllowed: isAllowed(parseRobots(robotsBody, token), homeUrl),
  }));
}

/** Tokens a robots.txt names and blocks from the home page. Unnamed tokens follow `*`, which the
 * normal crawl check already reports, so they are not repeated here. */
export function blockedAiCrawlers(robotsBody: string, homeUrl: string): string[] {
  return aiCrawlerAccess(robotsBody, homeUrl)
    .filter((a) => a.named && !a.homeAllowed)
    .map((a) => a.token);
}

/** Visible words in the first HTML (scripts, styles, templates, noscript and comments removed). */
export function visibleWordCount(html: string): number {
  const text = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|template|noscript)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<head\b[\s\S]*?<\/head\s*>/gi, " ")
    .replace(/<[^>]*>/g, " ");
  return (text.match(/[\p{L}\p{N}]+/gu) ?? []).length;
}

/** True when the first HTML shows no words at all but loads at least one script. */
export function noContentWithoutJs(html: string): boolean {
  return visibleWordCount(html) === 0 && /<script\b/i.test(html);
}
