import { describe, expect, it } from "vitest";
import {
  buildAuditReportPreview,
  type AuditReportSnapshot,
} from "./audit-report-preview.fixture.ts";

const complete: AuditReportSnapshot = {
  finishedAt: new Date("2026-12-12T00:03:00Z"),
  pagesChecked: 7,
  totalFindings: 11,
  detailsTruncated: false,
};

describe("offline AR/EN audit report preview", () => {
  it("preserves stored totals and lays out Arabic right to left without formatting counts as strings", () => {
    expect(buildAuditReportPreview("ar", complete)).toEqual({
      locale: "ar",
      direction: "rtl",
      origin: "saved_audit",
      coverage: "complete",
      observedAt: "2026-12-12T00:03:00.000Z",
      pagesChecked: 7,
      totalFindings: 11,
    });
  });

  it("labels truncated findings as partial without inferring coverage from the stored totals", () => {
    expect(buildAuditReportPreview("en", { ...complete, detailsTruncated: true })).toMatchObject({
      direction: "ltr",
      coverage: "partial_details",
      pagesChecked: 7,
      totalFindings: 11,
    });
  });

  it("keeps no accepted audit distinct from a successful audit with zero findings", () => {
    expect(buildAuditReportPreview("ar", null)).toEqual({
      locale: "ar",
      direction: "rtl",
      coverage: "no_data",
    });
    expect(buildAuditReportPreview("en", { ...complete, totalFindings: 0 })).toMatchObject({
      coverage: "complete",
      totalFindings: 0,
    });
  });

  it("keeps malformed boundaries distinct from an absent saved audit", () => {
    for (const value of [
      undefined,
      "fixture string",
      { ...complete, finishedAt: complete.finishedAt.toISOString() },
      { ...complete, detailsTruncated: "false" },
      { finishedAt: complete.finishedAt, pagesChecked: 7, totalFindings: 11 },
    ]) {
      expect(buildAuditReportPreview("en", value)).toEqual({
        locale: "en",
        direction: "ltr",
        coverage: "invalid_snapshot",
      });
    }
  });

  it.each<Partial<AuditReportSnapshot>>([
    { pagesChecked: -1 },
    { totalFindings: 2.5 },
    { finishedAt: new Date(NaN) },
    { pagesChecked: 1.1 },
    { totalFindings: -1 },
    { totalFindings: Number.MAX_SAFE_INTEGER + 1 },
  ])("flags inconsistent complete snapshots instead of rendering a misleading report", (patch) => {
    expect(buildAuditReportPreview("en", { ...complete, ...patch })).toEqual({
      locale: "en",
      direction: "ltr",
      coverage: "invalid_snapshot",
    });
  });
});
