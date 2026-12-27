import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SitesPage from "./page";

const fixture = vi.hoisted(() => ({ listWorkspaceSites: vi.fn(), role: "admin" }));
vi.mock("../../../../../../lib/sites-service", () => ({
  listWorkspaceSites: fixture.listWorkspaceSites,
}));
vi.mock("../../../../../../lib/workspace-context", () => ({
  getWorkspaceContext: () => Promise.resolve({ userId: "u", workspaceId: "w", role: fixture.role }),
}));
vi.mock("./actions", () => ({ addSiteAction: vi.fn() }));

const IDN = "xn--mgbh0fb.xn--mgberp4a5d4ar";
const UNICODE = "مثال.السعودية";

const show = async (lang = "ar") =>
  render(
    await SitesPage({
      params: Promise.resolve({ locale: lang, ws: "demo" }),
      searchParams: Promise.resolve({}),
    }),
  );

beforeEach(() => {
  fixture.role = "admin";
  fixture.listWorkspaceSites.mockReset();
});

describe("sites list", () => {
  it("shows an internationalised domain in its Unicode form, not the stored punycode", async () => {
    fixture.listWorkspaceSites.mockResolvedValueOnce([
      { id: "s1", domain: IDN, status: "verified" },
    ]);
    await show();
    expect(screen.getByText(UNICODE)).toBeTruthy();
    expect(screen.queryByText(IDN)).toBeNull();
  });

  it("leaves a plain ASCII domain as stored", async () => {
    fixture.listWorkspaceSites.mockResolvedValueOnce([
      { id: "s1", domain: "example.com", status: "pending" },
    ]);
    await show();
    expect(screen.getByText("example.com")).toBeTruthy();
  });

  it("shows the name the owner typed above its domain", async () => {
    fixture.listWorkspaceSites.mockResolvedValueOnce([
      { id: "s1", domain: "example.com", displayName: "My shop", status: "verified" },
    ]);
    await show();
    expect(screen.getByText("My shop")).toBeTruthy();
    expect(screen.getByText("example.com")).toBeTruthy();
  });

  it("offers the optional display name in the add form", async () => {
    fixture.listWorkspaceSites.mockResolvedValueOnce([]);
    await show();
    expect(screen.getByLabelText("الاسم المعروض (اختياري)")).toBeTruthy();
  });

  it("shows the empty state only when the workspace has no site at all", async () => {
    fixture.listWorkspaceSites.mockResolvedValueOnce([]);
    await show();
    expect(screen.getByRole("heading", { level: 2 })).toBeTruthy();
  });
});
