import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import WorkspaceLayout from "./layout";

const state: {
  session: { userId: string } | null;
  workspaces: { id: string; name: string; slug: string; role: string }[];
  asked: string[];
} = { session: null, workspaces: [], asked: [] };

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
    "aria-current"?: "page";
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  usePathname: () => "/en/w/acme/members",
}));
vi.mock("../../../../../lib/session", () => ({
  getSession: () => Promise.resolve(state.session),
}));
vi.mock("../../../../../lib/tenancy-service", () => ({
  getWorkspaceService: () => ({
    listWorkspaces: (id: string) => {
      state.asked.push(id);
      return Promise.resolve(state.workspaces);
    },
  }),
}));

async function renderFor(ws: string) {
  const tree = await WorkspaceLayout({
    params: Promise.resolve({ locale: "en", ws }),
    children: <p>{"tenant-content"}</p>,
  });
  return render(tree);
}

describe("workspace layout", () => {
  beforeEach(() => {
    state.session = { userId: "u1" };
    state.workspaces = [{ id: "w1", name: "Acme", slug: "acme", role: "member" }];
    state.asked = [];
  });

  it("renders the page for a member and reads only the signed-in user's list", async () => {
    await renderFor("acme");
    expect(screen.getByText("tenant-content")).toBeInTheDocument();
    expect(state.asked).toEqual(["u1"]);
  });

  it("shows workspace section links and marks the current one", async () => {
    await renderFor("acme");
    expect(screen.getByRole("link", { name: "Members" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Sites" })).toHaveAttribute("href", "/en/w/acme/sites");
    expect(screen.getByRole("link", { name: "Settings" })).not.toHaveAttribute("aria-current");
  });

  it("returns 404 for another tenant's slug and for a slug that does not exist alike", async () => {
    await expect(renderFor("other-tenant")).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(renderFor("nope")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(screen.queryByText("tenant-content")).toBeNull();
  });

  it("returns 404 without a session and does not query workspaces", async () => {
    state.session = null;
    await expect(renderFor("acme")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(state.asked).toEqual([]);
  });
});
