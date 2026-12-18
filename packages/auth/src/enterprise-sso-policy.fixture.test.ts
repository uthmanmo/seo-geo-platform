import { expect, it } from "vitest";
import { enterpriseSsoFixtureDecision as check } from "./enterprise-sso-policy.fixture.ts";

const binding = {
  workspaceId: "workspace",
  issuer: "https://idp.example.test/tenant",
  revision: 2,
  clientId: "client-fixture",
};
const input = {
  expectedWorkspaceId: binding.workspaceId,
  state: {
    ...binding,
    nonce: "nonce-fixture",
    startedFrom: "login-start-fixture",
    expiresAt: 2000,
  },
  config: { ...binding, enabledInFixture: true },
  identity: {
    issuer: binding.issuer,
    clientId: binding.clientId,
    nonce: "nonce-fixture",
    subject: "person-fixture",
  },
  link: {
    workspaceId: binding.workspaceId,
    issuer: binding.issuer,
    subject: "person-fixture",
    revision: 2,
    userId: "member",
    active: true,
  },
  member: {
    workspaceId: binding.workspaceId,
    userId: "member",
    stepUpRequired: false,
    active: true,
  },
  startBinding: "login-start-fixture",
  now: 1000,
};
const denied = { status: "denied" };
it("describes eligibility for an already linked current member without creating a session", () => {
  expect(check(input)).toEqual({
    status: "eligible_fixture",
    workspaceId: "workspace",
    userId: "member",
  });
  expect(check({ ...input, member: { ...input.member, stepUpRequired: true } })).toEqual({
    status: "step_up_required",
    workspaceId: "workspace",
    userId: "member",
  });
});
it("fails closed if consumed state, exact issuer, nonce, audience or current revision is missing or changed", () => {
  for (const patch of [
    { state: null },
    { now: 2000 },
    { startBinding: "other" },
    { config: { ...input.config, revision: 3 } },
    { config: { ...input.config, enabledInFixture: false } },
    { identity: null },
    { identity: { ...input.identity, issuer: "https://idp.example.test/another" } },
    { identity: { ...input.identity, clientId: "another" } },
    { identity: { ...input.identity, nonce: "another" } },
  ])
    expect(check({ ...input, ...patch })).toEqual(denied);
});
it("never substitutes email or IdP membership for a workspace-scoped link and local member", () => {
  for (const patch of [
    { link: null },
    { link: { ...input.link, active: false } },
    { link: { ...input.link, workspaceId: "other" } },
    { link: { ...input.link, subject: "other" } },
    { link: { ...input.link, revision: 1 } },
    { member: null },
    { member: { ...input.member, active: false } },
    { member: { ...input.member, userId: "other" } },
  ])
    expect(check({ ...input, ...patch })).toEqual(denied);
});

it("requires independent selected-workspace scope even when all returned records agree", () => {
  const other = "other-fixture-workspace";
  expect(check({ ...input, expectedWorkspaceId: other })).toEqual(denied);
  expect(check({ ...input, expectedWorkspaceId: "" })).toEqual(denied);
  expect(
    check({
      ...input,
      state: { ...input.state, workspaceId: other },
      config: { ...input.config, workspaceId: other },
      link: { ...input.link, workspaceId: other },
      member: { ...input.member, workspaceId: other },
    }),
  ).toEqual(denied);
});

it("does not infer active access or missing step-up evidence from malformed fixture records", () => {
  const patch = { ...input, member: { ...input.member, stepUpRequired: undefined } };
  expect(check(patch as unknown as Parameters<typeof check>[0])).toEqual(denied);
  const wrongFlag = { ...input, config: { ...input.config, enabledInFixture: "true" } };
  expect(check(wrongFlag as unknown as Parameters<typeof check>[0])).toEqual(denied);
});
