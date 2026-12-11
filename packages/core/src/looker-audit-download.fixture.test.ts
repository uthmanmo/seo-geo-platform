import { expect, it, vi } from "vitest";
import { prepareLookerAuditDownloadFixture as prepare } from "./looker-audit-download.fixture.ts";

const input = {
  workspaceId: "workspace",
  userId: "user",
  siteId: "00000000-0000-0000-0000-000000000001",
  version: "1",
  source: "audit",
  from: "2024-02-29",
  through: "2024-02-29",
};
const context = {
  member: { workspaceId: input.workspaceId, userId: input.userId },
  site: { workspaceId: input.workspaceId, siteId: input.siteId, verified: true },
  sessionId: "local-session",
  paid: { workspaceId: input.workspaceId, plan: "pro", status: "active" },
} as const;
const records = {
  workspaceId: input.workspaceId,
  siteId: input.siteId,
  rows: [
    { snapshotId: "00000000-0000-0000-0000-000000000002", sourceDate: input.from, pagesFound: 0 },
  ],
};
const denied = { status: "unavailable" };
type Deps = Parameters<typeof prepare>[0];

it("never reads snapshots until the site and plan are approved and the request validates", async () => {
  const snapshots = vi.fn<Deps["snapshots"]>();
  for (const invalid of [
    null,
    { ...context, paid: null },
    { ...context, paid: { ...context.paid, plan: "basic" } },
    { ...context, site: { ...context.site, verified: false } },
    { ...context, site: { ...context.site, workspaceId: "other" } },
  ])
    await expect(
      prepare({ access: () => Promise.resolve(invalid), snapshots }, input),
    ).resolves.toEqual(denied);
  await expect(
    prepare({ access: () => Promise.resolve(context), snapshots }, { ...input, source: "ga4" }),
  ).resolves.toEqual({ status: "source_unavailable" });
  expect(snapshots).not.toHaveBeenCalled();
});

it("revalidates before returning bytes and refuses a stale session, lost membership or wrong tenant", async () => {
  for (const changed of [
    null,
    { ...context, sessionId: "replacement" },
    { ...context, paid: null },
    { ...context, member: null },
  ]) {
    const access = vi
      .fn<Deps["access"]>()
      .mockResolvedValueOnce(context)
      .mockResolvedValueOnce(changed);
    await expect(
      prepare({ access, snapshots: () => Promise.resolve(records) }, input),
    ).resolves.toEqual(denied);
  }
  const access = () => Promise.resolve(context);
  await expect(
    prepare(
      { access, snapshots: () => Promise.resolve({ ...records, workspaceId: "other" }) },
      input,
    ),
  ).resolves.toEqual(denied);
  await expect(
    prepare({ access, snapshots: () => Promise.resolve(records) }, input),
  ).resolves.toMatchObject({ status: "ready", filename: "rasad-audit-v1.csv" });
});
