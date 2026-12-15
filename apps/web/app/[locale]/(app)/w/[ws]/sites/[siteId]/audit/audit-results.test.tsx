import { render, screen, within } from "@testing-library/react";
import { buildAuditReport, FINDING_META, messageKeyFor } from "@seo-geo/core/audit-report";
import { formatNumber, translate } from "@seo-geo/i18n";
import { describe, expect, it } from "vitest";
import { AreaCards, AuditSummary, FindingGuide, FixFirst, SeverityStrip } from "./audit-results";

const t = (key: string): string => translate("en", key);
const fmt = (n: number): string => formatNumber(n, "en", "latn");
const report = buildAuditReport(
  [
    { url: "https://a.test/1", code: "title_missing" },
    { url: "https://a.test/2", code: "title_missing" },
    { url: "https://a.test/2", code: "description_missing" },
    { url: "https://a.test/3", code: "eeat_no_author" },
  ],
  { sampleSize: 2 },
);

describe("audit results components", () => {
  it("summary ring shows pages without a high-severity problem out of pages checked", () => {
    render(
      <AuditSummary
        t={t}
        fmt={fmt}
        report={report}
        pagesChecked={5}
        total={4}
        extra={<div data-testid="extra" />}
      />,
    );
    expect(screen.getByRole("img", { name: "3 / 5" })).toBeTruthy();
    expect(screen.getByText("Pages without a high-severity problem")).toBeTruthy();
    expect(screen.getByTestId("extra")).toBeTruthy();
  });
  it("shows verified totals but no ring or affected-page count for partial findings", () => {
    render(
      <AuditSummary
        t={t}
        fmt={fmt}
        report={report}
        pagesChecked={5}
        total={9000}
        truncated
        extra={null}
      />,
    );
    expect(screen.getByText("Audit totals")).toBeVisible();
    expect(screen.getByText("5")).toBeVisible();
    expect(screen.getByText("9,000")).toBeVisible();
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.queryByText("Pages with findings")).toBeNull();
  });
  it("never goes below zero if the page count is smaller than the pages with a finding", () => {
    render(
      <AuditSummary t={t} fmt={fmt} report={report} pagesChecked={1} total={4} extra={null} />,
    );
    expect(screen.getByRole("img", { name: "0 / 1" })).toBeTruthy();
  });
  it("severity strip lists all four levels with the real counts", () => {
    render(<SeverityStrip t={t} fmt={fmt} report={report} />);
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(4);
    const first = items[0];
    if (first === undefined) throw new Error("no severity tile");
    expect(within(first).getByText("2")).toBeTruthy();
  });
  it("area cards: an area with no finding says so, others link to their section", () => {
    render(<AreaCards t={t} fmt={fmt} report={report} />);
    expect(screen.getAllByText("No problems found")).toHaveLength(3);
    const link = screen.getByRole("link", { name: /Search/ });
    expect(link.getAttribute("href")).toBe("#area-seo");
  });
  it("fix first lists high-severity groups only, and renders nothing without any", () => {
    const { container, rerender } = render(<FixFirst t={t} fmt={fmt} report={report} />);
    expect(container.querySelectorAll("li")).toHaveLength(1);
    rerender(
      <FixFirst
        t={t}
        fmt={fmt}
        report={buildAuditReport([{ url: "https://a.test/1", code: "eeat_no_author" }], {
          sampleSize: 1,
        })}
      />,
    );
    expect(container.querySelectorAll("li")).toHaveLength(0);
  });
  it("renders in Arabic without missing keys", () => {
    const ar = (key: string): string => translate("ar", key);
    render(<SeverityStrip t={ar} fmt={(n) => formatNumber(n, "ar", "arab")} report={report} />);
    expect(screen.getByText("المشكلات حسب الخطورة")).toBeTruthy();
  });
});

describe("finding guidance", () => {
  const codes = [...Object.keys(FINDING_META), "http_status_404", "fetch_timeout"];
  it("every finding code has a why and a how-to-fix text in English and Arabic", () => {
    for (const lang of ["en", "ar"] as const) {
      for (const code of codes) {
        const key = messageKeyFor(code).replace("audit.finding.", "audit.guide.");
        for (const part of ["why", "fix"]) {
          const text = translate(lang, `${key}.${part}`);
          expect(text, `${lang} ${key}.${part}`).not.toBe(`${key}.${part}`);
          expect(text.length).toBeGreaterThan(20);
        }
      }
    }
  });
  it("shows why and fix for a known finding", () => {
    render(<FindingGuide t={t} messageKey="audit.finding.noindex" />);
    expect(screen.getByText("Why it matters")).toBeTruthy();
    expect(screen.getByText("How to fix")).toBeTruthy();
    expect(screen.getByText(t("audit.guide.noindex.fix"))).toBeTruthy();
  });
  it("shows nothing for a finding without a description yet", () => {
    const { container } = render(<FindingGuide t={t} messageKey="audit.finding.unknown" />);
    expect(container.innerHTML).toBe("");
  });
});
