// US-1.5: the free public AI-readiness tool's run cache. One row per run: the visitor's URL, a
// sha256 of its normalized form for the lookup, and the computed result. No user id and no IP is
// ever stored here; the rate limiter owns the abuse boundary. The table is shared (not tenant
// scoped) by design — see migration 0039.
import { createHash } from "node:crypto";
import type { Queryable } from "./sv-usage.js";

export const FREE_TOOL_AI_READINESS = "ai_readiness" as const;

/** One finding line of a free-tool result: the catalog code plus how often it hit the page. */
export interface FreeToolFinding {
  code: string;
  count: number;
}

export interface FreeToolResult {
  /** 0-100, presentation only (see the spec): starts at 100, deductions per finding severity. */
  score: number;
  findings: FreeToolFinding[];
  /** Named AI crawlers the origin's robots.txt blocks from the checked page. */
  blockedAiCrawlers: string[];
  /** The final URL after redirects, which is what was analyzed. */
  finalUrl: string;
  fetchedAt: string;
}

export interface FreeToolRun {
  id: string;
  url: string;
  result: FreeToolResult;
  createdAt: Date;
}

/** sha256 hex of the normalized URL: lower-cased scheme and host, default ports dropped. */
export function freeToolUrlHash(normalizedUrl: string): string {
  return createHash("sha256").update(normalizedUrl).digest("hex");
}

/** The newest stored run for one normalized URL, or null. */
export async function latestFreeToolRun(
  db: Queryable,
  urlHash: string,
): Promise<FreeToolRun | null> {
  const r = await db.query(
    `select id, url, result, created_at from free_tool_runs
      where tool = $1 and url_hash = $2 order by created_at desc limit 1`,
    [FREE_TOOL_AI_READINESS, urlHash],
  );
  const row = r.rows[0];
  if (row === undefined) return null;
  return {
    id: String(row.id),
    url: String(row.url),
    result: row.result as FreeToolResult,
    createdAt: row.created_at as Date,
  };
}

/** Store one run. Returns its id. */
export async function recordFreeToolRun(
  db: Queryable,
  run: { urlHash: string; url: string; result: FreeToolResult },
): Promise<string> {
  const r = await db.query(
    `insert into free_tool_runs (tool, url_hash, url, result) values ($1, $2, $3, $4) returning id`,
    [FREE_TOOL_AI_READINESS, run.urlHash, run.url, JSON.stringify(run.result)],
  );
  const id: unknown = r.rows[0]?.id;
  if (typeof id !== "string") throw new Error("free tool run insert returned no id");
  return id;
}
