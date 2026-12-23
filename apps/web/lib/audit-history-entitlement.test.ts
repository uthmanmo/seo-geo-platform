import { expect, it } from "vitest";
import { configuredAuditEntitlement } from "./audit-history-entitlement";

const id = "34133515-935e-4626-8d0d-5b44b77dab65";
const elsewhere = "19f5569f-bf4b-4638-99c4-885970b176fb";
const now = new Date("2026-12-23T12:00:00.000Z");
const record = { workspaceId: id, plan: "basic", expiresAt: "2026-12-24T12:00:00Z" };
const configured = (rows: unknown, workspace = id, at = now) =>
  configuredAuditEntitlement(JSON.stringify(rows), workspace, at);

it("recognizes only a current exact-workspace record, with case-insensitive UUID identity", () => {
  expect(configured([record], id.toUpperCase(), now)).toEqual({
    workspaceId: id.toUpperCase(),
    plan: "basic",
    status: "active",
  });
  expect(configured([record], elsewhere)).toBeNull();
  expect(configured([record], id, new Date(record.expiresAt))).toBeNull();
});

it("does not grant access from missing, unreadable, malformed, ambiguous or oversized settings", () => {
  expect(configuredAuditEntitlement(undefined, id, now)).toBeNull();
  expect(configuredAuditEntitlement("[", id, now)).toBeNull();
  expect(configuredAuditEntitlement(" ".repeat(32769), id, now)).toBeNull();
  for (const rows of [
    [],
    [record, { ...record, workspaceId: id.toUpperCase(), plan: "pro" }],
    [record, { ...record, workspaceId: elsewhere, plan: "free" }],
    [{ ...record, expiresAt: "2027-02-30T00:00:00Z" }],
    [{ ...record, status: "unknown" }],
  ]) {
    expect(configured(rows)).toBeNull();
  }
});
