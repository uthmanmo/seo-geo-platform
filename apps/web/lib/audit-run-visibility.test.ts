import { beforeEach, expect, it, vi } from "vitest";

const read = vi.hoisted(() => ({
  latestRun: vi.fn(),
  auditHistoryPage: vi.fn(),
  completedRunById: vi.fn(),
  diffCompletedRun: vi.fn(),
}));
vi.mock("@seo-geo/db/sites", () => read);
import { selectAuditRuns } from "./audit-run-visibility";

const db = { query: vi.fn() };
const shown = { id: "shown", status: "completed" };
const previous = { id: "previous", status: "completed" };
beforeEach(() => {
  vi.resetAllMocks();
  read.auditHistoryPage.mockResolvedValue({ runs: [shown, previous], older: null });
});

it("retains recent reads for paid history without computing a comparison for Basic", async () => {
  const result = await selectAuditRuns(db, "workspace", "site", {
    audit: "history",
    advancedComparisons: false,
  });
  expect(result?.runs).toEqual([shown, previous]);
  expect(read.auditHistoryPage).toHaveBeenCalledExactlyOnceWith(db, "workspace", "site", undefined);
  expect(read.latestRun).not.toHaveBeenCalled();
  expect(await result?.comparison()).toBeNull();
  expect(read.diffCompletedRun).not.toHaveBeenCalled();
});

it("binds a paid comparison to the exact displayed completed run", async () => {
  read.diffCompletedRun.mockResolvedValue({ previousRunId: previous.id });
  const result = await selectAuditRuns(db, "workspace", "site", {
    audit: "history",
    advancedComparisons: true,
  });
  expect(result?.run).toEqual(shown);
  expect(await result?.comparison()).toEqual({ previousRunId: previous.id });
  expect(read.diffCompletedRun).toHaveBeenCalledExactlyOnceWith(db, "workspace", "site", shown.id);
});

it("does not substitute a paid comparison while the displayed run is queued", async () => {
  const queued = { id: "queued", status: "queued" };
  read.auditHistoryPage.mockResolvedValueOnce({ runs: [queued, shown], older: null });
  const result = await selectAuditRuns(db, "workspace", "site", {
    audit: "history",
    advancedComparisons: true,
  });
  expect(result?.run).toEqual(queued);
  expect(await result?.comparison()).toBeNull();
  expect(read.diffCompletedRun).not.toHaveBeenCalled();
});

const cursor = "34133515-935e-4626-8d0d-5b44b77dab65";
const selection = "34133515-935e-4626-8d0d-5b44b77dab66";
const paid = { audit: "history", advancedComparisons: true } as const;

it("never reads free history even with valid supplied selectors", async () => {
  read.latestRun.mockResolvedValue(shown);
  const result = await selectAuditRuns(
    db,
    "workspace",
    "site",
    { audit: "latest_only", advancedComparisons: true },
    { before: cursor, auditRun: selection },
  );
  expect(result).toMatchObject({ run: shown, runs: [shown], history: null, historical: false });
  expect(read.auditHistoryPage).not.toHaveBeenCalled();
  expect(read.completedRunById).not.toHaveBeenCalled();
});

it("reads the scoped selected report without replacing it with the latest or comparing it", async () => {
  read.completedRunById.mockResolvedValue(previous);
  read.auditHistoryPage.mockResolvedValue({ runs: [previous], older: null });
  const result = await selectAuditRuns(db, "workspace", "site", paid, {
    before: cursor,
    auditRun: selection,
  });
  expect(result).toMatchObject({
    run: previous,
    historical: true,
    history: { older: null, pastFirstPage: true },
  });
  expect(await result?.comparison()).toBeNull();
  expect(read.completedRunById).toHaveBeenCalledExactlyOnceWith(db, "workspace", "site", selection);
  expect(read.auditHistoryPage).toHaveBeenCalledExactlyOnceWith(db, "workspace", "site", cursor);
  expect(read.latestRun).not.toHaveBeenCalled();
  expect(read.diffCompletedRun).not.toHaveBeenCalled();
});

it("keeps the current audit when listing older runs without selecting one", async () => {
  read.latestRun.mockResolvedValue(shown);
  read.auditHistoryPage.mockResolvedValue({ runs: [previous], older: selection });
  const result = await selectAuditRuns(db, "workspace", "site", paid, { before: cursor });
  expect(result).toMatchObject({
    run: shown,
    runs: [previous],
    historical: false,
    history: { older: selection, pastFirstPage: true },
  });
});

it("refuses unavailable and malformed selected reports rather than probing or falling back", async () => {
  read.completedRunById.mockResolvedValue(null);
  expect(
    await selectAuditRuns(db, "workspace", "site", paid, { auditRun: [selection, cursor] }),
  ).toBeNull();
  expect(read.completedRunById).not.toHaveBeenCalled();
  expect(await selectAuditRuns(db, "workspace", "site", paid, { auditRun: selection })).toBeNull();
  expect(read.auditHistoryPage).not.toHaveBeenCalled();
  expect(read.latestRun).not.toHaveBeenCalled();
});
