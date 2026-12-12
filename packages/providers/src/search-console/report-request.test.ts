import { describe, expect, it } from "vitest";
import { buildGscReportRequest } from "./report-request.ts";

const base = {
  property: "sc-domain:example.test",
  verifiedOrigin: "https://example.test",
  from: "2024-02-01",
  through: "2024-02-29",
};

describe("offline Search Console request description", () => {
  it("binds a trusted domain property to the exact verified HTTPS origin", () => {
    const request = buildGscReportRequest(base);
    expect(request).toMatchObject({
      siteUrl: base.property,
      sourceTimezone: "America/Los_Angeles",
      body: {
        startDate: base.from,
        endDate: base.through,
        dimensions: ["date"],
        type: "web",
        aggregationType: "auto",
        dataState: "final",
        rowLimit: 29,
        scope: "overall",
      },
    });
    const filter = request?.body.dimensionFilterGroups[0].filters[0];
    expect(filter).toMatchObject({ dimension: "page", operator: "includingRegex" });
    const test = new RegExp(filter?.expression ?? "");
    expect(test.test("https://example.test/path")).toBe(true);
    for (const url of [
      "https://other.test/?u=https://example.test/",
      "http://example.test/",
      "https://www.example.test/",
      "https://exampleXtest/",
      "https://example.test.other.test/",
      "https://example.test:444/",
    ])
      expect(test.test(url)).toBe(false);
  });

  it("also accepts the exact selected root URL-prefix property", () => {
    expect(buildGscReportRequest({ ...base, property: "https://example.test/" })?.siteUrl).toBe(
      "https://example.test/",
    );
  });

  it.each([
    { property: "sc-domain:test" },
    { property: "https://example.test/path/" },
    { verifiedOrigin: "https://EXAMPLE.test" },
    { verifiedOrigin: "https://example.test:443" },
    { verifiedOrigin: "http://example.test" },
    { verifiedOrigin: "https://user@example.test" },
    { from: "2023-02-29" },
    { from: "2024-03-01" },
    { through: "2024-03-03" },
  ])("declines unsupported selection, origin or date window", (patch) => {
    expect(buildGscReportRequest({ ...base, ...patch })).toBeNull();
  });
});
