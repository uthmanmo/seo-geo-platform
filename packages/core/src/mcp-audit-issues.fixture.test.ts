import { describe, expect, it, vi } from "vitest";
import { listMcpFixtureAuditIssues } from "./mcp-audit-issues.fixture.js";
import { replyToSitesFixtureMessage } from "./mcp-sites-message.fixture.js";

const actor = { subjectId: "fixture-actor", workspaceId: "fixture-ws" };
const context = { ...actor, scopes: ["audit:read"] };
const siteId = "fixture-site";
const report = {
  workspaceId: actor.workspaceId,
  siteId,
  asOf: "2026-12-23T08:00:00.000Z",
  partial: false,
  issues: [
    { code: "title_missing", pages: 2, sampleUrls: ["https://fixture.test/page"] },
    { code: "http_status_404", pages: 1 },
  ],
};
const reader = () => vi.fn().mockResolvedValue(report);
const call = (args: unknown) => ({
  jsonrpc: "2.0",
  id: 22,
  method: "tools/call",
  params: { name: "rasad_list_audit_issues", arguments: args },
});
const readSites = vi.fn();

describe("latest audit issues fixture", () => {
  it("binds scope and site before reading and returns only bounded issue counts", async () => {
    const readLatest = reader();
    await expect(
      listMcpFixtureAuditIssues({ context, siteId, readLatest, limit: 1 }),
    ).resolves.toEqual({
      status: "ok",
      source: "saved_audit",
      asOf: report.asOf,
      siteId,
      partial: true,
      severityProvisional: true,
      issues: [{ code: "title_missing", pages: 2, severity: "high" }],
    });
    expect(readLatest).toHaveBeenCalledExactlyOnceWith(actor, siteId);
  });

  it("does not infer zero issues when no report exists, and retains legitimate empty and partial reports", async () => {
    const readLatest = reader();
    readLatest.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...report, issues: [] });
    const request = { context, siteId, readLatest, limit: 100 };
    await expect(listMcpFixtureAuditIssues(request)).resolves.toEqual({ status: "no_data" });
    await expect(listMcpFixtureAuditIssues(request)).resolves.toMatchObject({
      status: "ok",
      partial: false,
      issues: [],
    });
    readLatest.mockResolvedValueOnce({ ...report, partial: true });
    await expect(listMcpFixtureAuditIssues(request)).resolves.toMatchObject({
      status: "ok",
      partial: true,
    });
  });

  it("rejects other-tenant or other-site results, invalid evidence and a failed reader", async () => {
    const readLatest = reader();
    const request = { context, siteId, readLatest, limit: 100 };
    for (const patch of [
      { workspaceId: "fixture-other" },
      { siteId: "fixture-other" },
      { asOf: "2026-02-30T00:00:00.000Z" },
      { issues: [{ code: "__proto__", pages: 1 }] },
      { issues: [{ code: "title_missing", pages: -1 }] },
      { issues: [report.issues[0], report.issues[0]] },
    ]) {
      readLatest.mockResolvedValueOnce({ ...report, ...patch });
      await expect(listMcpFixtureAuditIssues(request)).resolves.toEqual({ status: "unavailable" });
    }
    readLatest.mockRejectedValueOnce(new Error("private fixture detail"));
    await expect(listMcpFixtureAuditIssues(request)).resolves.toEqual({ status: "unavailable" });
  });

  it("does not call the reader without audit scope", async () => {
    const readLatest = reader();
    const result = await replyToSitesFixtureMessage(call({ site_id: siteId }), {
      context: { ...actor, scopes: ["sites:read"] },
      readLatest,
      readSites,
    });
    expect(readLatest).not.toHaveBeenCalled();
    expect(result).toMatchObject({ result: { isError: true } });
    expect(JSON.stringify(result)).not.toContain(report.asOf);
  });

  it("advertises only configured fixtures and rejects historical, scope and over-limit arguments", async () => {
    const readLatest = reader();
    const without = await replyToSitesFixtureMessage(
      { jsonrpc: "2.0", id: 1, method: "tools/list" },
      { context, readSites },
    );
    expect(JSON.stringify(without)).not.toContain("rasad_list_audit_issues");
    const server = { context, readLatest, readSites };
    const listed = await replyToSitesFixtureMessage(
      { jsonrpc: "2.0", id: 1, method: "tools/list" },
      server,
    );
    expect(JSON.stringify(listed)).toContain("rasad_list_audit_issues");
    for (const args of [
      { site_id: siteId, run_id: "older-run" },
      { site_id: siteId, workspace_id: "fixture-other" },
      { site_id: siteId, limit: 101 },
      { site_id: "https://fixture.test" },
    ]) {
      await expect(replyToSitesFixtureMessage(call(args), server)).resolves.toMatchObject({
        error: { code: -32602 },
      });
    }
    expect(readLatest).not.toHaveBeenCalled();
    const result = await replyToSitesFixtureMessage(call({ site_id: siteId }), server);
    expect(result).toMatchObject({
      result: { structuredContent: { source: "saved_audit", partial: false } },
    });
    expect(JSON.stringify(result)).not.toContain("sampleUrls");
  });
});
