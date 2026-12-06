// WO-P1-01D: crawler settings from the environment. Nothing here is read from code defaults for the
// crawler's identity: CRAWLER_NAME and CRAWLER_INFO_URL have no default. The pacing defaults are the
// numbers the owner approved on 2026-12-06 (docs/product/owner-decisions-2026-12-06-batch2.md):
// 1 second between requests and a 15 minute run limit. Every other number has no default and is
// required when crawling is enabled.
// Errors list variable names and rules, never values.
import { z } from "zod";
import type { Politeness } from "./audit-runner.ts";

/** Same rule as the robots product token check in audit-job.ts. */
export const CRAWLER_TOKEN = /^[A-Za-z][A-Za-z0-9_-]{2,39}$/;

/** Owner-approved defaults (2026-12-06). */
export const CRAWLER_DEFAULTS = {
  minDelayMs: 1000,
  maxRunMs: 900_000,
  /** Longest Crawl-delay honoured. */
  crawlDelayCapMs: 30_000,
  /** Retries for 5xx and timeouts: two, after 1 s then 4 s. */
  serverErrorBackoffMs: [1000, 4000],
} as const;

const PLACEHOLDER_WORDS = ["unset", "placeholder", "changeme", "change-me", "todo", "tbd", "xxx"];
const PLACEHOLDER_HOSTS = /(^|\.)(example\.(com|org|net|test)|localhost|invalid|test)$/i;

/** A name or URL that is clearly a placeholder must never reach a real request. */
export function looksLikePlaceholder(value: string): boolean {
  const v = value.toLowerCase();
  return PLACEHOLDER_WORDS.some((w) => v.includes(w));
}

const emptyToUndefined = (v: unknown): unknown =>
  typeof v === "string" && v.trim() === "" ? undefined : v;
const optional = <T extends z.ZodType>(s: T) => z.preprocess(emptyToUndefined, s.optional());
const posInt = (max: number) => z.coerce.number().int().min(1).max(max);

const infoUrl = z.string().refine((v) => {
  try {
    const u = new URL(v);
    return (
      u.protocol === "https:" &&
      u.username === "" &&
      u.password === "" &&
      !PLACEHOLDER_HOSTS.test(u.hostname) &&
      !looksLikePlaceholder(v)
    );
  } catch {
    return false;
  }
}, "must be a real https:// URL without credentials (no placeholder host)");

const shape = z.object({
  CRAWLER_NAME: optional(
    z
      .string()
      .regex(
        CRAWLER_TOKEN,
        "must be 3 to 40 letters, digits, dash or underscore, starting with a letter",
      )
      .refine((v) => !looksLikePlaceholder(v), "must not be a placeholder"),
  ),
  CRAWLER_INFO_URL: optional(infoUrl),
  CRAWLER_VERSION: optional(
    z.string().regex(/^[0-9]+(\.[0-9]+){0,2}$/, "must look like 1 or 1.2 or 1.2.3"),
  ),
  AUDIT_MAX_PAGES: optional(posInt(1000)),
  AUDIT_MAX_DEPTH: optional(posInt(10)),
  AUDIT_MIN_DELAY_MS: optional(z.coerce.number().int().min(0).max(60_000)),
  AUDIT_MAX_RUN_MS: optional(z.coerce.number().int().min(1000).max(3_600_000)),
  AUDIT_FETCH_TIMEOUT_MS: optional(z.coerce.number().int().min(1000).max(120_000)),
  AUDIT_MAX_BYTES: optional(z.coerce.number().int().min(1024).max(50_000_000)),
});

export interface CrawlerConfig {
  productToken: string;
  userAgent: string;
  maxPages: number;
  maxDepth: number;
  minDelayMs: number;
  maxRunMs: number;
  politeness: Politeness;
  fetchTimeoutMs: number;
  maxBytes: number;
}

export interface CrawlerConfigIssue {
  path: string;
  message: string;
}

export class CrawlerConfigError extends Error {
  readonly issues: CrawlerConfigIssue[];
  constructor(issues: CrawlerConfigIssue[]) {
    super(
      "Invalid crawler settings:\n" + issues.map((i) => `  - ${i.path}: ${i.message}`).join("\n"),
    );
    this.name = "CrawlerConfigError";
    this.issues = issues;
  }
}

/** `<NAME>/<version> (+<info url>)`. Both parts are validated first, so no placeholder gets through. */
export function buildUserAgent(name: string, version: string, url: string): string {
  return `${name}/${version} (+${url})`;
}

const REQUIRED_WHEN_ENABLED = [
  "CRAWLER_NAME",
  "CRAWLER_INFO_URL",
  "AUDIT_MAX_PAGES",
  "AUDIT_MAX_DEPTH",
  "AUDIT_FETCH_TIMEOUT_MS",
  "AUDIT_MAX_BYTES",
] as const;

/**
 * Validates the crawler variables. A value that is present is always checked. Crawling off: returns
 * null and requires nothing. Crawling on: the identity and the numbers without an approved default
 * are required, and the error names the variables only.
 */
export function readCrawlerConfig(
  source: Record<string, string | undefined>,
  enabled: boolean,
): CrawlerConfig | null {
  const parsed = shape.safeParse(source);
  const issues: CrawlerConfigIssue[] = parsed.success
    ? []
    : parsed.error.issues.map((i) => ({
        path: i.path.map(String).join(".") || "(root)",
        message: i.message,
      }));
  if (!parsed.success) throw new CrawlerConfigError(issues);
  const v = parsed.data;
  if (!enabled) return null;
  for (const name of REQUIRED_WHEN_ENABLED) {
    if (v[name] === undefined) issues.push({ path: name, message: "required when crawling is on" });
  }
  if (issues.length > 0) throw new CrawlerConfigError(issues);
  const name = v.CRAWLER_NAME;
  const url = v.CRAWLER_INFO_URL;
  const maxPages = v.AUDIT_MAX_PAGES;
  const maxDepth = v.AUDIT_MAX_DEPTH;
  const fetchTimeoutMs = v.AUDIT_FETCH_TIMEOUT_MS;
  const maxBytes = v.AUDIT_MAX_BYTES;
  if (
    name === undefined ||
    url === undefined ||
    maxPages === undefined ||
    maxDepth === undefined ||
    fetchTimeoutMs === undefined ||
    maxBytes === undefined
  ) {
    // Unreachable: the required check above already threw. Kept so the types are narrowed honestly.
    throw new CrawlerConfigError(issues);
  }
  return {
    productToken: name,
    userAgent: buildUserAgent(name, v.CRAWLER_VERSION ?? "1.0", url),
    maxPages,
    maxDepth,
    minDelayMs: v.AUDIT_MIN_DELAY_MS ?? CRAWLER_DEFAULTS.minDelayMs,
    maxRunMs: v.AUDIT_MAX_RUN_MS ?? CRAWLER_DEFAULTS.maxRunMs,
    politeness: {
      crawlDelayCapMs: CRAWLER_DEFAULTS.crawlDelayCapMs,
      serverErrorBackoffMs: [...CRAWLER_DEFAULTS.serverErrorBackoffMs],
      halveOnRateLimit: true,
    },
    fetchTimeoutMs,
    maxBytes,
  };
}
