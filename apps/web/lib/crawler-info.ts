import { buildUserAgent, readCrawlerConfig } from "@seo-geo/core/crawler-config";

export interface CrawlerInfo {
  /** The name, only when it passes the same checks the worker uses. Never a default. */
  name: string | null;
  /** The real user agent, only when the name and the info URL both pass. */
  userAgent: string | null;
}

type Env = Record<string, string | undefined>;

/**
 * What the public crawler page may show. There is no production default name (owner decision 2):
 * with no valid CRAWLER_NAME the page says the name is not published. Any invalid value is treated as
 * not set, so a placeholder never appears on the page.
 */
export function crawlerInfo(env: Env = process.env): CrawlerInfo {
  try {
    readCrawlerConfig(env, false);
  } catch {
    return { name: null, userAgent: null };
  }
  const name = env.CRAWLER_NAME?.trim() ?? "";
  if (name === "") return { name: null, userAgent: null };
  const url = env.CRAWLER_INFO_URL?.trim() ?? "";
  if (url === "") return { name, userAgent: null };
  const given = env.CRAWLER_VERSION?.trim() ?? "";
  const version = given === "" ? "1.0" : given;
  return { name, userAgent: buildUserAgent(name, version, url) };
}
