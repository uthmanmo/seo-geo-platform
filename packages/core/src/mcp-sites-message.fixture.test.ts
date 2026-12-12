import { describe, expect, it, vi } from "vitest";
import { replyToSitesFixtureMessage } from "./mcp-sites-message.fixture.js";

const context = { subjectId: "actor", workspaceId: "a", scopes: ["sites:read"] };
const asOf = "2026-12-12T00:00:00Z";
const site = { id: "1", domain: "example.test", status: "verified" as const };
const call = (args: object, name = "rasad_list_sites") => ({
  jsonrpc: "2.0",
  id: 9,
  method: "tools/call",
  params: { name, arguments: args },
});
const read = () => vi.fn().mockResolvedValue({ asOf, sites: [{ ...site, workspaceId: "a" }] });

describe("MCP read-only operation messages offline", () => {
  it("lists only the read-only tool and serializes an allowlisted result", async () => {
    const readSites = read();
    const server = { context, readSites };
    const list = { jsonrpc: "2.0", id: "list", method: "tools/list" };
    expect(await replyToSitesFixtureMessage(list, server)).toMatchObject({
      id: "list",
      result: { tools: [{ name: "rasad_list_sites" }] },
    });
    expect(readSites).not.toHaveBeenCalled();
    const output = { status: "ok", source: "rasad_workspace", asOf, sites: [site] };
    expect(await replyToSitesFixtureMessage(call({}), server)).toEqual({
      jsonrpc: "2.0",
      id: 9,
      result: {
        structuredContent: output,
        content: [{ type: "text", text: JSON.stringify(output) }],
      },
    });
    expect(readSites).toHaveBeenCalledExactlyOnceWith({ subjectId: "actor", workspaceId: "a" });
  });

  it("rejects write tool names, client-supplied identity, wrong workspace and missing scope", async () => {
    const readSites = read();
    const send = (message: unknown) => replyToSitesFixtureMessage(message, { context, readSites });
    for (const req of [call({}, "rasad_start_audit"), call({ workspace_id: "a", context })]) {
      expect(await send(req)).toMatchObject({ id: 9, error: { code: -32602 } });
    }
    expect(await send(call({ workspace_id: "b" }))).toMatchObject({ result: { isError: true } });
    expect(
      await replyToSitesFixtureMessage(call({}), {
        context: { ...context, scopes: [] },
        readSites,
      }),
    ).toMatchObject({ result: { isError: true } });
    expect(readSites).not.toHaveBeenCalled();
  });

  it("rejects explicit null arguments rather than treating them as omitted", async () => {
    const readSites = read();
    const message = call({});
    expect(
      await replyToSitesFixtureMessage(
        {
          ...message,
          params: { ...message.params, arguments: null },
        },
        { context, readSites },
      ),
    ).toMatchObject({ error: { code: -32602 } });
    expect(readSites).not.toHaveBeenCalled();
  });

  it("does not expose a mixed-tenant response or internal exception", async () => {
    const readSites = read()
      .mockResolvedValueOnce({ asOf, sites: [{ ...site, workspaceId: "b" }] })
      .mockRejectedValueOnce(new Error("private fixture detail"));
    for (let attempt = 0; attempt < 2; attempt += 1) {
      expect(await replyToSitesFixtureMessage(call({}), { context, readSites })).toEqual({
        jsonrpc: "2.0",
        id: 9,
        result: { isError: true, content: [{ type: "text", text: "Sites unavailable" }] },
      });
    }
  });
});
