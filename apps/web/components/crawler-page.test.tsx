import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CrawlerPage, crawlerMetadata } from "./crawler-page";

afterEach(() => {
  vi.unstubAllEnvs();
  document.body.innerHTML = "";
});

describe("crawler page", () => {
  it("says the name is not published when none is configured", () => {
    vi.stubEnv("CRAWLER_NAME", "");
    render(<CrawlerPage lang="en" />);
    expect(screen.getByText("The crawler name has not been published yet.")).toBeTruthy();
    expect(screen.queryByText(/RasadBot/)).toBeNull();
  });
  it("shows the configured name and the user agent", () => {
    vi.stubEnv("CRAWLER_NAME", "TestBot");
    vi.stubEnv("CRAWLER_INFO_URL", "https://crawler.rasad-test.dev/crawler");
    render(<CrawlerPage lang="en" />);
    expect(screen.getByText("TestBot")).toBeTruthy();
    expect(screen.getByText("TestBot/1.0 (+https://crawler.rasad-test.dev/crawler)")).toBeTruthy();
  });
  it("states the policy sections, scope and that crawling is off", () => {
    render(<CrawlerPage lang="en" />);
    expect(screen.getByText(/switched off/)).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 2 }).length).toBe(10);
    expect(screen.getByText(/Only sites whose ownership has been verified/)).toBeTruthy();
  });
  it("is draft and noindex until approved, and renders in Arabic", () => {
    vi.stubEnv("LEGAL_PAGES_APPROVED", "");
    render(<CrawlerPage lang="ar" />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("عن زاحف رصد");
    expect(screen.getByRole("note")).toBeTruthy();
    expect(crawlerMetadata("ar").robots).toEqual({ index: false, follow: false });
    vi.stubEnv("LEGAL_PAGES_APPROVED", "true");
    expect(crawlerMetadata("ar").robots).toBeUndefined();
  });
});
