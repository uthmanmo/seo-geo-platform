import { describe, expect, it } from "vitest";
import { buildGa4ReportRequest, classifyGa4ReportFailure } from "./report-request.js";

const input = {
  property: "properties/12345",
  verifiedHost: "shop.example.test",
  verifiedOrigin: "https://shop.example.test",
  from: "2024-02-01",
  through: "2024-03-02",
};

describe("GA4 report request contract", () => {
  it("pins one host and the session channel, never property-wide or grouped by host", () => {
    expect(buildGa4ReportRequest(input)).toEqual({
      property: "properties/12345",
      body: {
        dateRanges: [{ startDate: "2024-02-01", endDate: "2024-03-02" }],
        dimensions: [{ name: "date" }],
        metrics: [{ name: "sessions" }, { name: "keyEvents" }],
        dimensionFilter: {
          andGroup: {
            expressions: [
              {
                filter: {
                  fieldName: "hostName",
                  stringFilter: {
                    matchType: "EXACT",
                    caseSensitive: true,
                    value: "shop.example.test",
                  },
                },
              },
              {
                filter: {
                  fieldName: "sessionDefaultChannelGroup",
                  stringFilter: {
                    matchType: "EXACT",
                    caseSensitive: true,
                    value: "Organic Search",
                  },
                },
              },
            ],
          },
        },
        keepEmptyRows: false,
        limit: "31",
        returnPropertyQuota: true,
      },
    });
  });

  it.each([
    { property: "properties/0001" },
    { property: "https://example.test/properties/12345" },
    { property: "properties/1/runReport" },
    { verifiedHost: "example.test" },
    { verifiedHost: "*.example.test", verifiedOrigin: "https://*.example.test" },
    { verifiedHost: "143.2.2.1", verifiedOrigin: "https://143.2.2.1" },
    { verifiedHost: "shop.example.test.", verifiedOrigin: "https://shop.example.test." },
    { verifiedHost: "SHOP.example.test", verifiedOrigin: "https://SHOP.example.test" },
    { verifiedOrigin: "https://shop.example.test:443" },
    { verifiedOrigin: "https://shop.example.test/private" },
    { from: "28daysAgo" },
    { through: "2024-02-30" },
    { through: "2024-01-31" },
    { through: "2024-03-03" },
  ])("refuses unsafe or off-policy input (%j)", (overrides) => {
    expect(buildGa4ReportRequest({ ...input, ...overrides })).toBeNull();
  });

  it("accepts a single real leap day without inheriting extra request knobs", () => {
    const candidate = { ...input, from: "2024-02-29", through: "2024-02-29", offset: "999" };
    const report = buildGa4ReportRequest(candidate);
    expect(report?.body.limit).toBe("1");
    expect(report?.body).not.toHaveProperty("offset");
  });
});

describe("GA4 safe report failure outcomes", () => {
  it.each([
    [400, "unsupported"],
    [401, "reconnect"],
    [403, "reconnect"],
    [429, "quota_deferred"],
    [500, "transient_deferred"],
    [503, "transient_deferred"],
    [504, "transient_deferred"],
    [302, "unavailable"],
    [599, "unavailable"],
  ] as const)("maps status %s to %s without deciding retry timing", (status, expected) => {
    expect(classifyGa4ReportFailure(status)).toBe(expected);
  });
});
