import { render, screen, within } from "@testing-library/react";
import { buildAuditReport } from "@seo-geo/core/audit-report";
import { translate } from "@seo-geo/i18n";
import { describe, expect, it } from "vitest";
import { AreaCards, AuditSummary, FixFirst, SeverityStrip } from "./audit-results";

const t = (key: string): string => translate("en", key);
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
  it("never goes below zero if the page count is smaller than the pages with a finding", () => {
    render(<AuditSummary t={t} report={report} pagesChecked={1} total={4} extra={null} />);
    expect(screen.getByRole("img", { name: "0 / 1" })).toBeTruthy();
  });
  it("severity strip lists all four levels with the real counts", () => {
    render(<SeverityStrip t={t} report={report} />);
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(4);
    const first = items[0];
    if (first === undefined) throw new Error("no severity tile");
    expect(within(first).getByText("2")).toBeTruthy();
  });
  it("area cards: an area with no finding says so, others link to their section", () => {
    render(<AreaCards t={t} report={report} />);
    expect(screen.getAllByText("No problems found")).toHaveLength(3);
    const link = screen.getByRole("link", { name: /Search/ });
    expect(link.getAttribute("href")).toBe("#area-seo");
  });
  it("fix first lists high-severity groups only, and renders nothing without any", () => {
    const { container, rerender } = render(<FixFirst t={t} report={report} />);
    expect(container.querySelectorAll("li")).toHaveLength(1);
    rerender(
      <FixFirst
        t={t}
        report={buildAuditReport([{ url: "https://a.test/1", code: "eeat_no_author" }], {
          sampleSize: 1,
        })}
      />,
    );
    expect(container.querySelectorAll("li")).toHaveLength(0);
  });
  it("renders in Arabic without missing keys", () => {
    const ar = (key: string): string => translate("ar", key);
    render(<SeverityStrip t={ar} report={report} />);
    expect(screen.getByText("المشكلات حسب الخطورة")).toBeTruthy();
  });
});
