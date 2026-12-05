import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AuditPage from "./page";

const SITE = "11111111-1111-4111-8111-111111111111";
const state: { audit: unknown } = { audit: null };

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("../../../../../../../../lib/workspace-context", () => ({
  getWorkspaceContext: () =>
    Promise.resolve({ userId: "u", workspaceId: "w", slug: "acme", role: "viewer" }),
}));
vi.mock("../../../../../../../../lib/sites-service", () => ({
  getSiteAudit: () =>
    state.audit instanceof Error ? Promise.reject(state.audit) : Promise.resolve(state.audit),
}));

const site = (status: string) => ({ id: SITE, domain: "a.example.test", status });
const run = (status: string, extra: object = {}) => ({
  id: "r",
  status,
  pagesFound: 12,
  failureCode: null,
  createdAt: new Date(),
  startedAt: null,
  finishedAt: new Date("2026-12-05T10:00:00Z"),
  ...extra,
});

async function show(lang = "en") {
  render(await AuditPage({ params: Promise.resolve({ locale: lang, ws: "acme", siteId: SITE }) }));
}

beforeEach(() => {
  document.body.innerHTML = "";
});

describe("audit results page states", () => {
  it("empty (verified): says nothing was checked, no start button", async () => {
    state.audit = { site: site("verified"), run: null, report: null, total: 0, truncated: false };
    await show();
    expect(screen.getByText("No audit yet")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("empty (pending site): asks to verify first", async () => {
    state.audit = { site: site("pending"), run: null, report: null, total: 0, truncated: false };
    await show();
    expect(screen.getByText(/Verify ownership of this site first/)).toBeTruthy();
  });
  it("queued and running show plain status, no percentage", async () => {
    state.audit = {
      site: site("verified"),
      run: run("queued"),
      report: null,
      total: 0,
      truncated: false,
    };
    await show();
    expect(screen.getByText("The audit is waiting to start.")).toBeTruthy();
    document.body.innerHTML = "";
    state.audit = {
      site: site("verified"),
      run: run("running"),
      report: null,
      total: 0,
      truncated: false,
    };
    await show();
    expect(document.body.textContent).not.toMatch(/%/);
  });
  it("failed: shows the reason in words", async () => {
    state.audit = {
      site: site("verified"),
      run: run("failed", { failureCode: "robots_unreachable" }),
      report: null,
      total: 0,
      truncated: false,
    };
    await show();
    expect(screen.getByText(/could not read the robots.txt/)).toBeTruthy();
  });
  it("completed with findings: groups, counts, partial note, provisional note", async () => {
    state.audit = {
      site: site("verified"),
      run: run("completed"),
      report: {
        pagesWithFindings: 2,
        totalFindings: 3,
        bySeverity: { high: 0, medium: 2, low: 0, info: 0 },
        severityProvisional: true,
        groups: [
          {
            code: "title_missing",
            severity: "medium",
            category: "content",
            area: "seo",
            pages: 2,
            messageKey: "audit.finding.title_missing",
            sampleUrls: ["https://a.example.test/x"],
          },
        ],
      },
      total: 9000,
      truncated: true,
    };
    await show();
    expect(screen.getByText("9000")).toBeTruthy();
    expect(screen.getByText(/Only the first findings/)).toBeTruthy();
    expect(screen.getByText(/first proposal/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Search (SEO)" })).toBeTruthy();
    expect(screen.getByText("https://a.example.test/x")).toBeTruthy();
  });
  it("completed with none: says no problems; Arabic renders", async () => {
    state.audit = {
      site: site("verified"),
      run: run("completed"),
      report: {
        pagesWithFindings: 0,
        totalFindings: 0,
        bySeverity: { high: 0, medium: 0, low: 0, info: 0 },
        severityProvisional: true,
        groups: [],
      },
      total: 0,
      truncated: false,
    };
    await show("ar");
    expect(screen.getByText("لم نجد مشكلات في الصفحات التي فحصناها.")).toBeTruthy();
  });
  it("error: a failed read shows an alert, not a blank page", async () => {
    state.audit = new Error("db down");
    await show();
    expect(screen.getByRole("alert")).toBeTruthy();
  });
});
