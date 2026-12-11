import { describe, expect, it, vi } from "vitest";
import { readFixtureGa4Inventory } from "./property-inventory.js";

function page(property: string, displayName: string, nextPageToken?: string) {
  return {
    accountSummaries: [
      {
        account: "accounts/123",
        displayName: "Not returned",
        propertySummaries: [{ property, displayName, canEdit: true, parent: "accounts/123" }],
      },
    ],
    nextPageToken,
  };
}
const a = page("properties/101", "متجر", "continue");
const b = page("properties/202", "Shop");

describe("GA4 Admin property inventory fixtures", () => {
  it("requests only a fixed page size, follows opaque pagination, and returns only GA4 property choices", async () => {
    const read = vi
      .fn<(query: { pageSize: number; pageToken?: string }) => Promise<unknown>>()
      .mockResolvedValueOnce(a)
      .mockResolvedValueOnce(b);
    expect(await readFixtureGa4Inventory(read)).toEqual({
      status: "available",
      entries: [
        { provider: "ga4", property: "properties/101", label: "متجر" },
        { provider: "ga4", property: "properties/202", label: "Shop" },
      ],
    });
    expect(read.mock.calls).toEqual([
      [{ pageSize: 50 }],
      [{ pageSize: 50, pageToken: "continue" }],
    ]);
  });
  it("permits empty accounts and excludes unrecognized levels of provider data", async () => {
    expect(
      await readFixtureGa4Inventory(() =>
        Promise.resolve({ accountSummaries: [{ displayName: "empty" }] }),
      ),
    ).toEqual({ status: "available", entries: [] });
  });
  it("accepts an identical repeated property once but rejects contradictory names", async () => {
    const same = vi
      .fn<() => Promise<unknown>>()
      .mockResolvedValueOnce(a)
      .mockResolvedValueOnce(page("properties/101", "متجر"));
    expect(await readFixtureGa4Inventory(same)).toMatchObject({
      status: "available",
      entries: [{ property: "properties/101" }],
    });
    const conflict = vi
      .fn<() => Promise<unknown>>()
      .mockResolvedValueOnce(a)
      .mockResolvedValueOnce(page("properties/101", "Different"));
    expect(await readFixtureGa4Inventory(conflict)).toEqual({ status: "unavailable" });
  });
  it("fails closed on repeated tokens or excess pages, with no partial choices", async () => {
    const repeated = vi.fn<() => Promise<unknown>>().mockResolvedValue(a);
    expect(await readFixtureGa4Inventory(repeated)).toEqual({ status: "unavailable" });
    expect(repeated).toHaveBeenCalledTimes(2);
    const long = vi.fn((q: { pageSize: number; pageToken?: string }) =>
      Promise.resolve({ nextPageToken: `${q.pageToken ?? "start"}-next` }),
    );
    expect(await readFixtureGa4Inventory(long)).toEqual({ status: "unavailable" });
    expect(long).toHaveBeenCalledTimes(10);
  });
  it.each([
    page("properties/0", "Zero"),
    page("accounts/3", "Account"),
    page("properties/1", ""),
    page("properties/1", "x\u202ey"),
    page("properties/1", "x".repeat(151)),
    page("properties/1", "x", "\n"),
    {
      accountSummaries: [
        {
          propertySummaries: Array.from({ length: 101 }, (_, i) => ({
            property: `properties/${String(i + 1)}`,
            displayName: "Shop",
          })),
        },
      ],
    },
  ])("fails closed on invalid or excessive input", async (fixture) => {
    expect(await readFixtureGa4Inventory(() => Promise.resolve(fixture))).toEqual({
      status: "unavailable",
    });
  });
  it("maps fixture failures to a fixed outcome without including external errors", async () => {
    expect(await readFixtureGa4Inventory(() => Promise.reject(new Error("details")))).toEqual({
      status: "unavailable",
    });
  });
});
