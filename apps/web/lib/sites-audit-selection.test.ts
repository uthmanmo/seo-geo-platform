import { afterEach, beforeEach, expect, it, vi } from "vitest";

const read = vi.hoisted(() => ({
  auditHistoryPage: vi.fn(),
  completedRunById: vi.fn(),
  latestRun: vi.fn(),
  runFindings: vi.fn(),
  runCreditsCharged: vi.fn(),
  diffCompletedRun: vi.fn(),
}));
const readPlan = vi.hoisted(() => vi.fn());
const client = { query: vi.fn() };
vi.mock("./db-pool", () => ({ getPool: () => ({}) }));
vi.mock("@seo-geo/credits", () => ({ readWorkspacePlan: readPlan }));
vi.mock("@seo-geo/tenancy", async (original) => ({
  ...(await original<typeof import("@seo-geo/tenancy")>()),
  withMember: (
    _pool: unknown,
    actor: string,
    _workspace: string,
    _role: string,
    load: (db: typeof client) => unknown,
  ) => (actor === "nonmember" ? Promise.reject(new Error("forbidden")) : load(client)),
}));
vi.mock("@seo-geo/db/sites", () => ({
  ...read,
  getSite: () => Promise.resolve({ id: "selected-site" }),
}));

import { getSiteAudit } from "./sites-service";

beforeEach(() => {
  vi.resetAllMocks();
  readPlan.mockResolvedValue("basic");
  vi.stubEnv("AUDIT_HISTORY_ENTITLEMENTS", undefined);
});

it("only reads the latest completed result and its charges without paid evidence", async () => {
  const displayed = { id: "displayed-run", status: "completed" };
  const preceding = { id: "preceding-run", status: "completed" };
  read.auditHistoryPage.mockResolvedValue({ runs: [displayed, preceding], older: null });
  read.latestRun.mockResolvedValue(displayed);
  read.runFindings.mockResolvedValue({ rows: [], total: 0 });
  read.runCreditsCharged.mockResolvedValue(0);
  read.diffCompletedRun.mockResolvedValue(null);

  expect(await getSiteAudit("member", "workspace", "selected-site")).toMatchObject({
    run: displayed,
    runs: [displayed],
    diff: null,
    creditsCharged: 0,
  });
  expect(read.auditHistoryPage).not.toHaveBeenCalled();
  expect(read.latestRun).toHaveBeenCalledExactlyOnceWith(client, "workspace", "selected-site");
  expect(read.runFindings).toHaveBeenCalledExactlyOnceWith(client, "workspace", displayed.id, 5000);
  expect(read.runCreditsCharged).toHaveBeenCalledExactlyOnceWith(client, "workspace", displayed.id);
  expect(read.diffCompletedRun).not.toHaveBeenCalled();
});

it("does not substitute a completed comparison when the selected audit is still queued", async () => {
  const displayed = { id: "queued-run", status: "queued" };
  read.latestRun.mockResolvedValue(displayed);
  read.auditHistoryPage.mockResolvedValue({ runs: [displayed], older: null });
  expect(await getSiteAudit("member", "workspace", "selected-site")).toMatchObject({
    run: displayed,
    runs: [displayed],
    report: null,
    diff: null,
  });
  expect(read.runFindings).not.toHaveBeenCalled();
  expect(read.diffCompletedRun).not.toHaveBeenCalled();
});

it.each(["basic", "pro", "agency"])(
  "never treats stored plan %s as paid evidence",
  async (plan) => {
    readPlan.mockResolvedValueOnce(plan);
    read.latestRun.mockResolvedValue(null);
    expect(await getSiteAudit("member", "workspace", "selected-site")).toMatchObject({
      run: null,
      runs: [],
      plan,
      diff: null,
    });
    expect(read.auditHistoryPage).not.toHaveBeenCalled();
    expect(read.diffCompletedRun).not.toHaveBeenCalled();
  },
);

afterEach(() => vi.unstubAllEnvs());

it.each(["basic", "pro", "agency"])(
  "reads only the configured workspace's paid %s history scope",
  async (tier) => {
    const workspace = "34133515-935e-4626-8d0d-5b44b77dab65";
    vi.stubEnv(
      "AUDIT_HISTORY_ENTITLEMENTS",
      JSON.stringify([{ workspaceId: workspace, plan: tier, expiresAt: "2099-12-24T12:00:00Z" }]),
    );
    const shown = { id: "shown", status: "completed" };
    const prior = { id: "prior", status: "completed" };
    read.auditHistoryPage.mockResolvedValue({ runs: [shown, prior], older: null });
    read.runFindings.mockResolvedValue({ rows: [], total: 0 });
    read.diffCompletedRun.mockResolvedValue({ previousRunId: prior.id });
    expect(await getSiteAudit("member", workspace, "selected-site")).toMatchObject({
      runs: [shown, prior],
      diff: tier === "basic" ? null : { previousRunId: prior.id },
    });
    expect(read.auditHistoryPage).toHaveBeenCalledExactlyOnceWith(
      client,
      workspace,
      "selected-site",
      undefined,
    );
    expect(read.diffCompletedRun).toHaveBeenCalledTimes(tier === "basic" ? 0 : 1);
  },
);

it("does not read paid history or selected details when membership is absent or the grant expired", async () => {
  const workspace = "34133515-935e-4626-8d0d-5b44b77dab65";
  const query = { auditRun: "34133515-935e-4626-8d0d-5b44b77dab66", before: workspace };
  vi.stubEnv(
    "AUDIT_HISTORY_ENTITLEMENTS",
    JSON.stringify([{ workspaceId: workspace, plan: "agency", expiresAt: "2099-12-24T12:00:00Z" }]),
  );
  await expect(getSiteAudit("nonmember", workspace, "selected-site", query)).rejects.toThrow(
    "forbidden",
  );
  expect(read.latestRun).not.toHaveBeenCalled();
  vi.stubEnv(
    "AUDIT_HISTORY_ENTITLEMENTS",
    JSON.stringify([{ workspaceId: workspace, plan: "agency", expiresAt: "2000-12-24T12:00:00Z" }]),
  );
  read.latestRun.mockResolvedValue(null);
  expect(await getSiteAudit("member", workspace, "selected-site", query)).toMatchObject({
    history: null,
    historical: false,
  });
  expect(read.latestRun).toHaveBeenCalledExactlyOnceWith(client, workspace, "selected-site");
  expect(read.completedRunById).not.toHaveBeenCalled();
  expect(read.auditHistoryPage).not.toHaveBeenCalled();
  expect(read.runFindings).not.toHaveBeenCalled();
});
