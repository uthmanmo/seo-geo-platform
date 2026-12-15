import { expect, it } from "vitest";
import { createAuditRehearsalAdmissionFixture } from "./audit-rehearsal-admission.fixture.ts";

const scope = {
  buildId: "fixture-build",
  environmentId: "fixture-private",
  workspaceId: "fixture-team",
  siteId: "fixture-site",
  actorId: "fixture-owner",
  runId: "fixture-run",
  proofRevision: 2,
};
const limits = { pages: 3, depth: 1, seconds: 15 };
const permit = { ...scope, ...limits, notBefore: 100, notAfter: 200 };
const request = { ...scope, ...limits, ownershipVerified: true };

it("admits exactly one matching fictional run and does not spend admission on a failed match", () => {
  const desk = createAuditRehearsalAdmissionFixture(permit, () => 150);
  expect(desk.claim({ ...request, runId: "another" })).toBe("denied");
  expect(desk.claim({ ...request, pages: 2 })).toBe("admitted");
  expect(desk.claim(request)).toBe("closed");
  expect(Object.keys(desk).sort()).toEqual(["claim", "stop"]);
});

it("rejects foreign artifacts, authority, sites, owners, and verification revisions", () => {
  const desk = createAuditRehearsalAdmissionFixture(permit, () => 150);
  for (const change of [
    { buildId: "other" },
    { environmentId: "other" },
    { workspaceId: "other" },
    { siteId: "other" },
    { actorId: "other" },
    { proofRevision: 3 },
    { ownershipVerified: false },
    { ownershipVerified: "true" },
  ])
    expect(desk.claim({ ...request, ...change })).toBe("denied");
  expect(desk.claim(request)).toBe("admitted");
});

it("rejects out-of-window, unsound clock values and unsupported crawl bounds", () => {
  for (const now of [99, 200, Number.NaN, 150.5]) {
    expect(createAuditRehearsalAdmissionFixture(permit, () => now).claim(request)).toBe("denied");
  }
  const desk = createAuditRehearsalAdmissionFixture(permit, () => 100);
  for (const change of [
    { pages: 4 },
    { pages: 0 },
    { pages: Infinity },
    { depth: -1 },
    { depth: 2 },
    { seconds: 16 },
    { seconds: 1.5 },
  ]) {
    expect(desk.claim({ ...request, ...change })).toBe("denied");
  }
  expect(desk.claim({ ...request, depth: 0 })).toBe("admitted");
});

it("cannot reopen a stopped permit and does not accept malformed permits", () => {
  const desk = createAuditRehearsalAdmissionFixture(permit, () => 150);
  desk.stop();
  expect(desk.claim(request)).toBe("closed");
  for (const change of [
    { siteId: "" },
    { notBefore: 201 },
    { depth: Infinity },
    { proofRevision: 0 },
  ]) {
    expect(
      createAuditRehearsalAdmissionFixture({ ...permit, ...change }, () => 150).claim(request),
    ).toBe("denied");
  }
});
