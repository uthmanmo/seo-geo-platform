import { beforeEach, expect, it, vi } from "vitest";

const read = vi.hoisted(() => ({
  recentRuns: vi.fn(),
  latestRun: vi.fn(),
  runFindings: vi.fn(),
  runCreditsCharged: vi.fn(),
  diffCompletedRun: vi.fn(),
}));
const client = { query: vi.fn() };
vi.mock("./db-pool", () => ({ getPool: () => ({}) }));
vi.mock("@seo-geo/credits", () => ({ readWorkspacePlan: () => Promise.resolve("basic") }));
vi.mock("@seo-geo/tenancy", () => ({
  withMember: (
    _pool: unknown,
    _actor: string,
    _workspace: string,
    _role: string,
    load: (db: typeof client) => unknown,
  ) => load(client),
}));
vi.mock("@seo-geo/db/sites", () => ({
  ...read,
  getSite: () => Promise.resolve({ id: "selected-site" }),
}));

import { getSiteAudit } from "./sites-service";

beforeEach(() => {
  vi.resetAllMocks();
});

it("binds report, findings, credits and comparison to the first recent run", async () => {
  const displayed = { id: "displayed-run", status: "completed" };
  const preceding = { id: "preceding-run", status: "completed" };
  read.recentRuns.mockResolvedValue([displayed, preceding]);
  read.latestRun.mockResolvedValue({ id: "a-different-run", status: "completed" });
  read.runFindings.mockResolvedValue({ rows: [], total: 0 });
  read.runCreditsCharged.mockResolvedValue(0);
  read.diffCompletedRun.mockResolvedValue(null);

  expect(await getSiteAudit("member", "workspace", "selected-site")).toMatchObject({
    run: displayed,
    runs: [displayed, preceding],
    creditsCharged: 0,
  });
  expect(read.recentRuns).toHaveBeenCalledTimes(1);
  expect(read.latestRun).not.toHaveBeenCalled();
  expect(read.runFindings).toHaveBeenCalledExactlyOnceWith(client, "workspace", displayed.id, 5000);
  expect(read.runCreditsCharged).toHaveBeenCalledExactlyOnceWith(client, "workspace", displayed.id);
  expect(read.diffCompletedRun).toHaveBeenCalledExactlyOnceWith(
    client,
    "workspace",
    "selected-site",
    displayed.id,
  );
});

it("does not substitute a completed comparison when the selected audit is still queued", async () => {
  const displayed = { id: "queued-run", status: "queued" };
  read.recentRuns.mockResolvedValue([displayed, { id: "historical-run", status: "completed" }]);
  expect(await getSiteAudit("member", "workspace", "selected-site")).toMatchObject({
    run: displayed,
    report: null,
    diff: null,
  });
  expect(read.runFindings).not.toHaveBeenCalled();
  expect(read.diffCompletedRun).not.toHaveBeenCalled();
});
