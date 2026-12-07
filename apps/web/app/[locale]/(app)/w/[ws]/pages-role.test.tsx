import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MembersPage from "./members/page";
import TodayPage from "./today/page";

const state: { role: string; slugs: string[]; ledgerCalls: string[] } = {
  role: "viewer",
  slugs: ["acme"],
  ledgerCalls: [],
};

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("../../../../../lib/session", () => ({
  getSession: () => Promise.resolve({ userId: "u1", emailVerified: true }),
}));
vi.mock("../../../../../lib/credits-service", () => ({
  getLedger: () => ({
    balance: (id: string) => {
      state.ledgerCalls.push(id);
      return Promise.resolve(4200);
    },
  }),
}));
vi.mock("../../../../../lib/settings-data", () => ({
  readNumbering: () => Promise.resolve("latn"),
}));
vi.mock("../../../../../lib/sites-service", () => ({
  listWorkspaceSites: () => Promise.resolve([]),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("../../../../../lib/tenancy-service", () => ({
  getWorkspaceService: () => ({
    listMembersNamed: () => Promise.resolve([{ userId: "u1" }]),
    listWorkspaces: () =>
      Promise.resolve(
        state.slugs.map((slug) => ({ id: `id-${slug}`, name: slug, slug, role: state.role })),
      ),
  }),
}));

describe("workspace pages use the real role", () => {
  beforeEach(() => {
    state.role = "viewer";
    state.slugs = ["acme"];
    state.ledgerCalls = [];
  });

  it("a viewer gets no call to action even when the URL asks for owner", async () => {
    const tree = await TodayPage({ params: Promise.resolve({ locale: "en", ws: "acme" }) });
    render(tree);
    expect(screen.queryByRole("link", { name: "Add site" })).toBeNull();
    expect(screen.queryByText("Next best action")).toBeNull();
  });

  it("a member does not get the add-site call to action either", async () => {
    state.role = "member";
    const tree = await TodayPage({ params: Promise.resolve({ locale: "en", ws: "acme" }) });
    render(tree);
    expect(screen.queryByText("Next best action")).toBeNull();
  });

  it("an admin of an empty workspace is pointed to add a site", async () => {
    state.role = "admin";
    const tree = await TodayPage({ params: Promise.resolve({ locale: "en", ws: "acme" }) });
    render(tree);
    expect(screen.getByText("Next best action")).toBeInTheDocument();
    expect(
      screen.getAllByRole("link").some((l) => l.getAttribute("href") === "/en/w/acme/sites"),
    ).toBe(true);
  });

  it("members page returns 404 for a workspace the user does not belong to", async () => {
    await expect(
      MembersPage({ params: Promise.resolve({ locale: "en", ws: "other" }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("shows the real balance for the member's own workspace, read by workspace id", async () => {
    const tree = await TodayPage({ params: Promise.resolve({ locale: "en", ws: "acme" }) });
    const { container } = render(tree);
    expect(container.querySelector("[data-balance]")?.textContent).toBe("4,200");
    expect(state.ledgerCalls).toEqual(["id-acme"]);
  });

  it("never reads the ledger for a workspace the user is not in", async () => {
    await expect(
      TodayPage({
        params: Promise.resolve({ locale: "en", ws: "other" }),
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(state.ledgerCalls).toEqual([]);
  });
});
