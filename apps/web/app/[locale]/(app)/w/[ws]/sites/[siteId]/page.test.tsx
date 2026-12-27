import { render, screen } from "@testing-library/react";
import { translate } from "@seo-geo/i18n";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SiteDetailPage from "./page";

const fixture = vi.hoisted(() => ({ getWorkspaceSite: vi.fn(), role: "viewer" }));
vi.mock("../../../../../../../lib/sites-service", () => ({
  getWorkspaceSite: fixture.getWorkspaceSite,
}));
vi.mock("../../../../../../../lib/workspace-context", () => ({
  getWorkspaceContext: () => Promise.resolve({ userId: "u", workspaceId: "w", role: fixture.role }),
}));
vi.mock("../actions", () => ({
  archiveSiteAction: vi.fn(),
  renameSiteAction: vi.fn(),
  runCheckAction: vi.fn(),
  startCheckAction: vi.fn(),
}));

const id = "440e1027-b379-4d66-9582-cbc00c99defb";
const checkedAt = new Date("2026-12-18T00:00:00Z");
const verification = { status: "verified", checkedAt, failureCode: null };
const show = async (result: string, code?: string) =>
  render(
    await SiteDetailPage({
      params: Promise.resolve({ locale: "en", ws: "demo", siteId: id }),
      searchParams: Promise.resolve({ result, ...(code === undefined ? {} : { code }) }),
    }),
  );
const copy = (key: string) => translate("en", `sites.verify.${key}`);

describe("stored ownership check notices", () => {
  it("shows the success when the site and persisted proof agree", async () => {
    fixture.getWorkspaceSite.mockResolvedValueOnce({
      site: { id, domain: "site.example.test", status: "verified" },
      verification,
    });
    await show("verified");
    expect(screen.getByRole("status")).toHaveTextContent(copy("result.verified"));
  });

  it("does not show the old success on an archived site", async () => {
    fixture.getWorkspaceSite.mockResolvedValueOnce({
      site: { id, domain: "site.example.test", status: "archived" },
      verification,
    });
    await show("verified");
    expect(screen.queryByText(copy("result.verified"))).not.toBeInTheDocument();
  });

  it("uses the saved failure reason, not the return URL's reason", async () => {
    fixture.getWorkspaceSite.mockResolvedValueOnce({
      site: { id, domain: "site.example.test", status: "pending" },
      verification: { status: "failed", checkedAt, failureCode: "mismatch" },
    });
    await show("failed", "dns_failed");
    expect(screen.getByRole("alert")).toHaveTextContent(copy("failure.mismatch"));
    expect(screen.getByRole("alert")).not.toHaveTextContent(copy("failure.dns_failed"));
  });
});

it("shows an internationalised domain in its Unicode form", async () => {
  fixture.getWorkspaceSite.mockResolvedValueOnce({
    site: { id, domain: "xn--mgbh0fb.xn--mgberp4a5d4ar", status: "pending" },
    verification: null,
  });
  await show("");
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("مثال.السعودية");
});

it("titles the site with its display name and keeps the domain under it", async () => {
  fixture.getWorkspaceSite.mockResolvedValueOnce({
    site: { id, domain: "example.com", displayName: "My shop", status: "pending" },
    verification: null,
  });
  await show("");
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("My shop");
  expect(screen.getByText("example.com")).toBeTruthy();
});

it("lets an admin rename the site and prefills the current name", async () => {
  fixture.role = "admin";
  fixture.getWorkspaceSite.mockResolvedValueOnce({
    site: { id, domain: "example.com", displayName: "My shop", status: "verified" },
    verification: null,
  });
  await show("");
  const field = screen.getByLabelText("Display name (optional)") as HTMLInputElement;
  expect(field.value).toBe("My shop");
  expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
});

it("leaves the name field empty when the site still carries its domain", async () => {
  fixture.role = "admin";
  fixture.getWorkspaceSite.mockResolvedValueOnce({
    site: { id, domain: "example.com", displayName: "example.com", status: "pending" },
    verification: null,
  });
  await show("");
  expect((screen.getByLabelText("Display name (optional)") as HTMLInputElement).value).toBe("");
});

it("does not offer renaming to a viewer or on an archived site", async () => {
  fixture.getWorkspaceSite.mockResolvedValueOnce({
    site: { id, domain: "example.com", displayName: "My shop", status: "verified" },
    verification: null,
  });
  await show("");
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  fixture.role = "admin";
  fixture.getWorkspaceSite.mockResolvedValueOnce({
    site: { id, domain: "example.com", displayName: "My shop", status: "archived" },
    verification: null,
  });
  await show("");
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
});

beforeEach(() => {
  fixture.role = "viewer";
});

it.each(["pending", "expired"])(
  "explains recovery from an expired %s challenge to an admin",
  async (status) => {
    fixture.role = "admin";
    fixture.getWorkspaceSite.mockResolvedValueOnce({
      site: { id, domain: "site.example.test", status: "pending" },
      verification: {
        status,
        checkedAt,
        expiresAt: new Date(0),
        method: "dns_txt",
        token: "a".repeat(43),
      },
    });
    await show("");
    expect(screen.getByRole("status")).toHaveTextContent(copy("result.expired"));
    expect(screen.getByRole("button", { name: copy("start") })).toBeEnabled();
    expect(screen.queryByRole("button", { name: copy("check") })).not.toBeInTheDocument();
    expect(screen.queryByText("a".repeat(43))).not.toBeInTheDocument();
  },
);

it("does not tell a viewer to start a fresh check they lack permission to make", async () => {
  fixture.getWorkspaceSite.mockResolvedValueOnce({
    site: { id, domain: "site.example.test", status: "pending" },
    verification: { status: "pending", expiresAt: new Date(0) },
  });
  await show("");
  expect(screen.queryByText(copy("result.expired"))).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: copy("start") })).not.toBeInTheDocument();
});
