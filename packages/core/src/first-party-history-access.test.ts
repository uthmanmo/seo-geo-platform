import { expect, it } from "vitest";
import { firstPartyHistoryAccess as access } from "./first-party-history-access.ts";

const scope = { workspaceId: "here", userId: "member" };
const paidBasic = { workspaceId: "here", status: "active", plan: "basic" } as const;
const latest = { audit: "latest_only", advancedComparisons: false, exportCsv: false };

it("never gives access without a trusted matching membership", () => {
  expect(access(scope, null, paidBasic)).toBeNull();
  expect(access(scope, { ...scope, userId: "someone" }, paidBasic)).toBeNull();
  expect(access(scope, { ...scope, workspaceId: "another" }, paidBasic)).toBeNull();
});

it("fails closed to latest audit for trial, stale, missing and mismatched payment evidence", () => {
  for (const paid of [
    null,
    { ...paidBasic, status: "inactive" as const },
    { ...paidBasic, status: "unknown" as const },
    { ...paidBasic, plan: "unrecognized" },
    { ...paidBasic, workspaceId: "another" },
  ])
    expect(access(scope, scope, paid)).toEqual(latest);
});

it("gives paid Basic history and reserves advanced comparisons and export for paid Pro and Agency", () => {
  expect(access(scope, scope, paidBasic)).toEqual({ ...latest, audit: "history" });
  for (const plan of ["pro", "agency"] as const)
    expect(access(scope, scope, { ...paidBasic, plan })).toEqual({
      audit: "history",
      advancedComparisons: true,
      exportCsv: true,
    });
});
