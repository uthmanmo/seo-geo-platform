import { beforeEach, expect, it, vi } from "vitest";

const read = vi.hoisted(() => ({
  latestRun: vi.fn(),
  recentRuns: vi.fn(),
  diffCompletedRun: vi.fn(),
}));
vi.mock("@seo-geo/db/sites", () => read);
import { selectAuditRuns } from "./audit-run-visibility";

const db = { query: vi.fn() };
const shown = { id: "shown", status: "completed" };
const previous = { id: "previous", status: "completed" };
beforeEach(() => {
  vi.resetAllMocks();
  read.recentRuns.mockResolvedValue([shown, previous]);
});

it("retains recent reads for paid history without computing a comparison for Basic", async () => {
  const result = await selectAuditRuns(db, "workspace", "site", {
    audit: "history",
    advancedComparisons: false,
  });
  expect(result.runs).toEqual([shown, previous]);
  expect(read.recentRuns).toHaveBeenCalledExactlyOnceWith(db, "workspace", "site", 5);
  expect(read.latestRun).not.toHaveBeenCalled();
  expect(await result.comparison()).toBeNull();
  expect(read.diffCompletedRun).not.toHaveBeenCalled();
});

it("binds a paid comparison to the exact displayed completed run", async () => {
  read.diffCompletedRun.mockResolvedValue({ previousRunId: previous.id });
  const result = await selectAuditRuns(db, "workspace", "site", {
    audit: "history",
    advancedComparisons: true,
  });
  expect(result.run).toEqual(shown);
  expect(await result.comparison()).toEqual({ previousRunId: previous.id });
  expect(read.diffCompletedRun).toHaveBeenCalledExactlyOnceWith(db, "workspace", "site", shown.id);
});

it("does not substitute a paid comparison while the displayed run is queued", async () => {
  const queued = { id: "queued", status: "queued" };
  read.recentRuns.mockResolvedValueOnce([queued, shown]);
  const result = await selectAuditRuns(db, "workspace", "site", {
    audit: "history",
    advancedComparisons: true,
  });
  expect(result.run).toEqual(queued);
  expect(await result.comparison()).toBeNull();
  expect(read.diffCompletedRun).not.toHaveBeenCalled();
});
