import { describe, expect, it } from "vitest";
import { crawlerInfo } from "./crawler-info";

describe("crawlerInfo", () => {
  it("has no default name", () => {
    expect(crawlerInfo({})).toEqual({ name: null, userAgent: null });
    expect(crawlerInfo({ CRAWLER_NAME: "" })).toEqual({ name: null, userAgent: null });
  });
  it("treats a placeholder or malformed name as not set", () => {
    expect(crawlerInfo({ CRAWLER_NAME: "unset-bot" }).name).toBeNull();
    expect(crawlerInfo({ CRAWLER_NAME: "a b" }).name).toBeNull();
    expect(
      crawlerInfo({ CRAWLER_NAME: "TestBot", CRAWLER_INFO_URL: "http://x.test/crawler" }),
    ).toEqual({ name: null, userAgent: null });
  });
  it("shows the name alone when there is no info URL yet", () => {
    expect(crawlerInfo({ CRAWLER_NAME: "TestBot" })).toEqual({ name: "TestBot", userAgent: null });
  });
  it("builds the user agent from name, version and info URL", () => {
    const env = {
      CRAWLER_NAME: "TestBot",
      CRAWLER_VERSION: "2.1",
      CRAWLER_INFO_URL: "https://crawler.rasad-test.dev/crawler",
    };
    expect(crawlerInfo(env).userAgent).toBe(
      "TestBot/2.1 (+https://crawler.rasad-test.dev/crawler)",
    );
  });
});
