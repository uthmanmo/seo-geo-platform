import { describe, expect, it, vi } from "vitest";
import { listMcpFixtureSites, type McpSitesFixtureInput } from "./mcp-sites.fixture.ts";

const asOf = "2026-12-12T00:00:00.000Z";
const sample = {
  workspaceId: "w1",
  id: "site-1",
  domain: "example.test",
  status: "verified" as const,
  verificationToken: "fixture-private-field",
};

function fixture() {
  const readSites = vi.fn(() => Promise.resolve({ asOf, sites: [sample] }));
  const input: McpSitesFixtureInput = {
    context: { subjectId: "actor-1", workspaceId: "w1", scopes: ["sites:read"] },
    requestedWorkspaceId: "w1",
    readSites,
  };
  return { input, readSites };
}

describe("MCP list sites fixture", () => {
  it("forwards the bound actor and workspace, returning only allowlisted fields", async () => {
    const { input, readSites } = fixture();
    expect(await listMcpFixtureSites(input)).toEqual({
      status: "ok",
      source: "rasad_workspace",
      asOf,
      sites: [{ id: "site-1", domain: "example.test", status: "verified" }],
    });
    expect(readSites).toHaveBeenCalledExactlyOnceWith({ subjectId: "actor-1", workspaceId: "w1" });
  });

  it("denies a different workspace without invoking the reader", async () => {
    const { input, readSites } = fixture();
    expect(await listMcpFixtureSites({ ...input, requestedWorkspaceId: "w2" })).toEqual({
      status: "forbidden",
    });
    expect(readSites).not.toHaveBeenCalled();
  });

  it("does not infer a read grant from a write scope", async () => {
    const { input, readSites } = fixture();
    expect(
      await listMcpFixtureSites({
        ...input,
        context: { ...input.context, scopes: ["sites:write"] },
      }),
    ).toEqual({ status: "forbidden" });
    expect(readSites).not.toHaveBeenCalled();
  });

  it("fails closed on a mixed-tenant snapshot rather than returning partial data", async () => {
    const { input } = fixture();
    const readSites = () =>
      Promise.resolve({
        asOf,
        sites: [sample, { ...sample, id: "other", workspaceId: "w2" }],
      });
    expect(await listMcpFixtureSites({ ...input, readSites })).toEqual({ status: "unavailable" });
  });

  it("does not expose internal read errors", async () => {
    const { input } = fixture();
    const readSites = () => Promise.reject(new Error("fixture: internal detail"));
    expect(await listMcpFixtureSites({ ...input, readSites })).toEqual({ status: "unavailable" });
  });

  it("returns a sourced empty list without inventing an audit or score", async () => {
    const { input } = fixture();
    const readSites = () => Promise.resolve({ asOf, sites: [] });
    expect(await listMcpFixtureSites({ ...input, readSites })).toEqual({
      status: "ok",
      asOf,
      source: "rasad_workspace",
      sites: [],
    });
  });
});
