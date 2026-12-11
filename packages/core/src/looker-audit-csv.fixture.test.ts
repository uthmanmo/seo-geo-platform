import { expect, it } from "vitest";
import {
  lookerCsvCell as cell,
  renderLookerAuditCsvFixture as render,
} from "./looker-audit-csv.fixture.ts";

const siteKey = "00000000-0000-0000-0000-000000000001";
const a = "00000000-0000-0000-0000-000000000002";
const b = "00000000-0000-0000-0000-000000000003";
const rows = [
  { sourceDate: "2024-02-29", snapshotId: b, pagesFound: null },
  { sourceDate: "2024-02-29", snapshotId: a, pagesFound: 0 },
] as const;
const input = {
  version: "1",
  source: "audit",
  siteKey,
  from: "2024-02-28",
  through: "2024-02-29",
  rows,
};

it("outputs the fixed v1 header and stable audit grain; unknown is blank and observed zero is zero", () => {
  expect(render(input)).toEqual({
    status: "ready",
    filename: "rasad-audit-v1.csv",
    contentType: "text/csv; charset=utf-8",
    csv: [
      "schema_version,source,site_key,source_date,source_timezone,quality_state,snapshot_id,pages_found",
      `1,audit,${siteKey},2024-02-29,UTC,complete,${a},0`,
      `1,audit,${siteKey},2024-02-29,UTC,partial,${b},`,
      "",
    ].join("\r\n"),
  });
});

it("verifies bounds, ids, source and version without producing a false empty report", () => {
  expect(render({ ...input, rows: [] })).toEqual({ status: "no_data" });
  expect(render({ ...input, source: "ga4" })).toEqual({ status: "source_unavailable" });
  expect(render({ ...input, version: "2" })).toEqual({ status: "unsupported_version" });
  for (const patch of [
    { siteKey: '=HYPERLINK("x")' },
    { through: "2024-02-30" },
    { from: "2023-02-29" },
    { through: "2024-04-01" },
    { through: "2024-02-28" },
    { rows: [rows[0], rows[0]] },
    { rows: [{ ...rows[0], pagesFound: -1 }] },
  ])
    expect(render({ ...input, ...patch })).toEqual({ status: "invalid_input" });
});

it("quotes embedded separators and Unicode without letting spaced formulas execute", () => {
  expect(cell('رصد, "سجل"')).toBe('"رصد, ""سجل"""');
  expect(cell("  =1+1")).toBe("'  =1+1");
  expect(cell("\t@x")).toBe("'\t@x");
  expect(cell("two\nlines")).toBe('"two\nlines"');
});
