import { expect, it, vi } from "vitest";
import { readAuditHistoryFixture as read } from "./sv-audit-history.js";

const input = {
  workspaceId: "40000000-0000-0000-0000-000000000001",
  siteId: "40000000-0000-0000-0000-000000000002",
  from: "2024-02-28",
  through: "2024-02-29",
};

it("does not query invalid or oversized windows", async () => {
  const query = vi.fn<Parameters<typeof read>[0]["query"]>();
  for (const patch of [{ siteId: "bad" }, { from: "2024-02-31" }, { through: "2024-12-31" }])
    await expect(read({ query }, { ...input, ...patch })).resolves.toEqual({
      status: "invalid_window",
    });
  expect(query).not.toHaveBeenCalled();
});

it("does not present an incomplete capped list as a full history", async () => {
  const snapshot = { snapshotId: input.siteId, sourceDate: input.from, pagesFound: 0 };
  const query = vi.fn<Parameters<typeof read>[0]["query"]>();
  query.mockResolvedValueOnce({ rows: Array.from({ length: 101 }, () => snapshot) });
  query.mockResolvedValueOnce({ rows: [snapshot] });
  query.mockResolvedValueOnce({ rows: [] });
  await expect(read({ query }, input)).resolves.toEqual({ status: "narrow_window" });
  await expect(read({ query }, input)).resolves.toEqual({
    status: "available",
    sourceTimezone: "UTC",
    rows: [snapshot],
  });
  await expect(read({ query }, input)).resolves.toEqual({ status: "not_observed" });
});
