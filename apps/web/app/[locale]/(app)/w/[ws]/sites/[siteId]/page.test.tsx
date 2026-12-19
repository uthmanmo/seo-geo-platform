import { render, screen } from "@testing-library/react";
import { translate } from "@seo-geo/i18n";
import { describe, expect, it, vi } from "vitest";
import SiteDetailPage from "./page";

const fixture = vi.hoisted(() => ({ getWorkspaceSite: vi.fn() }));
vi.mock("../../../../../../../lib/sites-service", () => ({
  getWorkspaceSite: fixture.getWorkspaceSite,
}));
vi.mock("../../../../../../../lib/workspace-context", () => ({
  getWorkspaceContext: () => Promise.resolve({ userId: "u", workspaceId: "w", role: "viewer" }),
}));
vi.mock("../actions", () => ({
  archiveSiteAction: vi.fn(),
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
