import {
  listMcpFixtureAuditIssues,
  maxFixtureIssues,
  validFixtureIssueArguments,
  type McpAuditIssuesFixtureInput,
} from "./mcp-audit-issues.fixture.js";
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

const auditTool = {
  name: "rasad_list_audit_issues",
  description: "List counted issues from the latest stored audit for a site.",
  inputSchema: {
    type: "object",
    properties: {
      site_id: { type: "string", minLength: 1, maxLength: 128 },
      limit: { type: "integer", minimum: 1, maximum: maxFixtureIssues },
    },
    required: ["site_id"],
    additionalProperties: false,
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Unmounted operation-stage example. No parser, session negotiation, HTTP, or real authorization. */
export async function replyToSitesFixtureMessage(
  message: unknown,
  server: Pick<McpSitesFixtureInput, "context" | "readSites"> &
    Partial<Pick<McpAuditIssuesFixtureInput, "readLatest">>,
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
      ? result({ tools: server.readLatest === undefined ? [tool] : [tool, auditTool] })
      : error(-32602, "Invalid params");
  }
  if (message.method !== "tools/call") return error(-32601, "Method not available");
  if (!isRecord(params)) return error(-32602, "Tool unavailable");
  const args = params.arguments === undefined ? {} : params.arguments;
  if (params.name === auditTool.name && server.readLatest !== undefined) {
    if (!isRecord(args) || Object.keys(args).some((key) => key !== "site_id" && key !== "limit")) {
      return error(-32602, "Invalid params");
    }
    const { site_id: siteId, limit = maxFixtureIssues } = args;
    if (typeof limit !== "number" || !validFixtureIssueArguments(siteId, limit)) {
      return error(-32602, "Invalid params");
    }
    const report = await listMcpFixtureAuditIssues({
      context: server.context,
      siteId,
      limit,
      readLatest: server.readLatest,
    });
    if (report.status === "forbidden" || report.status === "unavailable") {
      return result({
        isError: true,
        content: [{ type: "text", text: "Audit issues unavailable" }],
      });
    }
    return result({
      structuredContent: report,
      content: [{ type: "text", text: JSON.stringify(report) }],
    });
  }
  if (params.name !== tool.name) return error(-32602, "Tool unavailable");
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
