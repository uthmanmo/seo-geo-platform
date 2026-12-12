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
});
