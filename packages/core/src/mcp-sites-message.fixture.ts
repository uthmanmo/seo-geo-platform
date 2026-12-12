import { listMcpFixtureSites, type McpSitesFixtureInput } from "./mcp-sites.fixture.js";

const tool = {
  name: "rasad_list_sites",
  description: "List sites in the current workspace.",
  inputSchema: {
    type: "object",
    properties: { workspace_id: { type: "string", minLength: 1 } },
    additionalProperties: false,
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Unmounted operation-stage example. No parser, session negotiation, HTTP, or real authorization. */
export async function replyToSitesFixtureMessage(
  message: unknown,
  server: Pick<McpSitesFixtureInput, "context" | "readSites">,
) {
  const id = isRecord(message) ? message.id : undefined;
  const requestId = typeof id === "string" || Number.isSafeInteger(id) ? id : null;
  const error = (code: number, message: string) => ({
    jsonrpc: "2.0",
    id: requestId,
    error: { code, message },
  });
  if (!isRecord(message) || message.jsonrpc !== "2.0" || requestId === null) {
    return error(-32600, "Invalid request");
  }
  const result = (body: object) => ({ jsonrpc: "2.0", id: requestId, result: body });
  const params = message.params;
  if (message.method === "tools/list") {
    return params === undefined || (isRecord(params) && Object.keys(params).length === 0)
      ? result({ tools: [tool] })
      : error(-32602, "Invalid params");
  }
  if (message.method !== "tools/call") return error(-32601, "Method not available");
  if (!isRecord(params) || params.name !== tool.name) return error(-32602, "Tool unavailable");
  const args = params.arguments === undefined ? {} : params.arguments;
  if (!isRecord(args) || Object.keys(args).some((key) => key !== "workspace_id")) {
    return error(-32602, "Invalid params");
  }
  const workspaceId = args.workspace_id;
  if (workspaceId !== undefined && (typeof workspaceId !== "string" || !workspaceId.trim())) {
    return error(-32602, "Invalid params");
  }
  const sites = await listMcpFixtureSites({
    ...server,
    ...(workspaceId === undefined ? {} : { requestedWorkspaceId: workspaceId }),
  });
  if (sites.status !== "ok") {
    return result({ isError: true, content: [{ type: "text", text: "Sites unavailable" }] });
  }
  return result({
    structuredContent: sites,
    content: [{ type: "text", text: JSON.stringify(sites) }],
  });
}
