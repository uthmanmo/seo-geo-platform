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
vi.mock("../../../../../lib/tenancy-service", () => ({
  getWorkspaceService: () => ({
    listWorkspaces: () =>
      Promise.resolve(
        state.slugs.map((slug) => ({ id: `id-${slug}`, name: slug, slug, role: state.role })),
      ),
  }),
}));

const ACTION = { name: /.+/ };

describe("workspace pages use the real role", () => {
  beforeEach(() => {
    state.role = "viewer";
    state.slugs = ["acme"];
    state.ledgerCalls = [];
  });

  it("a viewer gets no write control even when the URL asks for owner", async () => {
    const tree = await TodayPage({
      params: Promise.resolve({ locale: "en", ws: "acme" }),
      searchParams: Promise.resolve({ role: "owner" } as never),
    });
    render(tree);
    expect(screen.queryAllByRole("button", ACTION)).toHaveLength(0);
  });

  it("a member (shown as editor) does get the control", async () => {
    state.role = "member";
    const tree = await TodayPage({
      params: Promise.resolve({ locale: "en", ws: "acme" }),
      searchParams: Promise.resolve({}),
    });
    render(tree);
    expect(screen.getAllByRole("button", ACTION).length).toBeGreaterThan(0);
  });

  it("members page returns 404 for a workspace the user does not belong to", async () => {
    await expect(
      MembersPage({ params: Promise.resolve({ locale: "en", ws: "other" }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("shows the real balance for the member's own workspace, read by workspace id", async () => {
    const tree = await TodayPage({
      params: Promise.resolve({ locale: "en", ws: "acme" }),
      searchParams: Promise.resolve({}),
    });
    const { container } = render(tree);
    expect(container.querySelector("[data-balance]")?.textContent).toBe("4,200");
    expect(state.ledgerCalls).toEqual(["id-acme"]);
  });

  it("never reads the ledger for a workspace the user is not in", async () => {
    await expect(
      TodayPage({
        params: Promise.resolve({ locale: "en", ws: "other" }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(state.ledgerCalls).toEqual([]);
  });
});
