import { describe, expect, it } from "vitest";
import { renderAuditReportLayoutFixture } from "./audit-report-layout.fixture.js";

const snapshot = {
  finishedAt: new Date("2026-12-12T09:08:07Z"),
  pagesChecked: 1204,
  totalFindings: 0,
  detailsTruncated: true,
};

describe("synthetic bilingual audit layout", () => {
  it("sets language and direction while preserving isolated digits and stored zero in both variants", () => {
    for (const [locale, direction] of [
      ["ar", "rtl"],
      ["en", "ltr"],
    ] as const) {
      const html = renderAuditReportLayoutFixture(locale, snapshot);
      expect(html).toContain(`<html lang="${locale}" dir="${direction}">`);
      expect(html).toContain('<bdi dir="ltr">1204</bdi>');
      expect(html).toContain('<bdi dir="ltr">0</bdi>');
      expect(html).toContain('<time datetime="2026-12-12T09:08:07.000Z">');
      expect(html).not.toMatch(/<a\b|<button\b|<script\b/);
    }
  });

  it("marks partial details and never fabricates rows for invalid or missing data", () => {
    const empty = renderAuditReportLayoutFixture("en", null);
    const bad = renderAuditReportLayoutFixture("en", { ...snapshot, pagesChecked: -1 });
    expect(empty).toContain("No audit data to show.");
    expect(bad).toContain("This audit snapshot is invalid.");
    expect(empty).not.toContain("<dd>");
    expect(bad).not.toContain("<dd>");
    expect(renderAuditReportLayoutFixture("en", snapshot)).toContain(
      "finding details are incomplete",
    );
  });

  it("treats the template as an ordered selection and always retains the observation date", () => {
    const html = renderAuditReportLayoutFixture("en", snapshot, ["findings", "pages"]);
    expect(html.indexOf("Total findings")).toBeGreaterThan(-1);
    expect(html.indexOf("Total findings")).toBeLessThan(html.indexOf("Pages checked"));
    expect(html.indexOf("Pages checked")).toBeLessThan(html.indexOf("Observed at"));
    const selected = renderAuditReportLayoutFixture("ar", snapshot, ["findings"]);
    expect(selected).toContain('<bdi dir="ltr">0</bdi>');
    expect(selected).not.toContain('<bdi dir="ltr">1204</bdi>');
    expect(selected).toContain('<time datetime="2026-12-12T09:08:07.000Z">');
    expect(selected).toContain('role="note"');
  });

  const invalidSelections: unknown[] = [
    null,
    [],
    ["pages", "pages"],
    ["<img>"],
    ["pages", "findings", "pages"],
    Array<unknown>(1),
  ];
  it.each(invalidSelections.map((selection) => ({ selection })))(
    "rejects a malformed selection without reporting any data or reflecting it ($selection)",
    ({ selection }) => {
      const html = renderAuditReportLayoutFixture("en", snapshot, selection);
      expect(html).toContain("Choose known report sections without repeating them.");
      expect(html).not.toMatch(/<dd>|<time|<img>/);
    },
  );

  it("does not turn missing evidence into a selected metric with a zero value", () => {
    const empty = renderAuditReportLayoutFixture("en", null, ["findings"]);
    expect(empty).toContain("No audit data to show.");
    expect(empty).not.toContain("Total findings");
  });
});
