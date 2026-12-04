import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TenantError } from "@seo-geo/tenancy";
import MembersPage from "./page";
import { changeRoleAction, removeMemberAction } from "./actions";

const ME = "11111111-1111-4111-8111-111111111111";
const OWNER = "22222222-2222-4222-8222-222222222222";
const VIEWER = "33333333-3333-4333-8333-333333333333";

const state: {
  role: string;
  slugs: string[];
  fail: Error | null;
  calls: { role: unknown[][]; remove: unknown[][]; list: unknown[][] };
} = { role: "admin", slugs: ["acme"], fail: null, calls: { role: [], remove: [], list: [] } };

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));
const limit = { ok: true };
vi.mock("../../../../../../lib/rate-limits", () => ({
  RULES: { memberChange: { name: "member.change" } },
  withinLimit: () => Promise.resolve(limit.ok),
}));
vi.mock("../../../../../../lib/session", () => ({
  getSession: () => Promise.resolve({ userId: ME, emailVerified: true }),
}));
vi.mock("../../../../../../lib/tenancy-service", () => ({
  getWorkspaceService: () => ({
    listWorkspaces: () =>
      Promise.resolve(
        state.slugs.map((slug) => ({ id: `id-${slug}`, name: slug, slug, role: state.role })),
      ),
    listMembersNamed: (...args: unknown[]) => {
      state.calls.list.push(args);
      if (state.fail !== null) return Promise.reject(state.fail);
      return Promise.resolve([
        { userId: OWNER, displayName: "Olga", role: "owner", joinedAt: new Date() },
        { userId: ME, displayName: "Me", role: state.role, joinedAt: new Date() },
        { userId: VIEWER, displayName: null, role: "viewer", joinedAt: new Date() },
      ]);
    },
    changeRole: (...args: unknown[]) => {
      state.calls.role.push(args);
      if (state.fail !== null) return Promise.reject(state.fail);
      return Promise.resolve();
    },
    removeMember: (...args: unknown[]) => {
      state.calls.remove.push(args);
      if (state.fail !== null) return Promise.reject(state.fail);
      return Promise.resolve();
    },
  }),
}));

const page = (ws = "acme", locale = "en", error?: string) =>
  MembersPage({
    params: Promise.resolve({ locale, ws }),
    searchParams: Promise.resolve(error === undefined ? {} : { error }),
  });

describe("members page", () => {
  beforeEach(() => {
    state.role = "admin";
    state.slugs = ["acme"];
    state.fail = null;
    state.calls = { role: [], remove: [], list: [] };
  });

  it("reads members for the caller's own workspace id and user id", async () => {
    render(await page());
    expect(state.calls.list).toEqual([[ME, "id-acme"]]);
    expect(screen.getByText("Olga")).toBeTruthy();
    expect(screen.getByText("Unnamed member")).toBeTruthy();
    expect(screen.getByText("You")).toBeTruthy();
  });

  it("an admin gets controls for the viewer only, not for an owner or themselves", async () => {
    render(await page());
    expect(screen.getAllByRole("button", { name: "Update role" })).toHaveLength(1);
    const options = screen.getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["Viewer", "Editor", "Admin"]);
  });

  it("an owner may also offer the owner role and manage other owners' rows", async () => {
    state.role = "owner";
    render(await page());
    expect(screen.getAllByRole("button", { name: "Update role" })).toHaveLength(2);
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toContain("Owner");
  });

  it("a viewer and a member see the list and no controls", async () => {
    for (const role of ["viewer", "member"]) {
      state.role = role;
      const { unmount } = render(await page());
      expect(screen.queryAllByRole("button")).toHaveLength(0);
      expect(screen.getByText("Olga")).toBeTruthy();
      unmount();
    }
  });

  it("is a 404 for another tenant and shows an error, not a list, when the read fails", async () => {
    await expect(page("other")).rejects.toThrow("NEXT_NOT_FOUND");
    state.fail = new Error("db down");
    render(await page());
    expect(screen.getByRole("alert").textContent).toBe("Something went wrong. Try again.");
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
  });

  it("shows only the known error codes from the URL", async () => {
    const { unmount } = render(await page("acme", "en", "lastOwner"));
    expect(screen.getByRole("alert").textContent).toBe("A workspace needs at least one owner.");
    unmount();
    render(await page("acme", "en", "<script>"));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("renders Arabic", async () => {
    render(await page("acme", "ar"));
    expect(screen.getByText("أنت")).toBeTruthy();
  });
});

describe("member actions", () => {
  beforeEach(() => {
    limit.ok = true;
    state.role = "admin";
    state.slugs = ["acme"];
    state.fail = null;
    state.calls = { role: [], remove: [], list: [] };
  });

  it("change role uses the session user and the slug's workspace, whatever the form says", async () => {
    const form = new FormData();
    form.set("userId", VIEWER);
    form.set("role", "member");
    form.set("workspaceId", "id-other");
    form.set("actorId", OWNER);
    await expect(changeRoleAction("en", "acme", form)).rejects.toThrow(
      "REDIRECT /en/w/acme/members",
    );
    expect(state.calls.role).toEqual([[ME, "id-acme", VIEWER, "member"]]);
  });

  it("a refusal and a last-owner error come back as codes on the URL", async () => {
    const form = new FormData();
    form.set("userId", VIEWER);
    state.fail = new TenantError("forbidden");
    await expect(removeMemberAction("en", "acme", form)).rejects.toThrow(
      "REDIRECT /en/w/acme/members?error=forbidden",
    );
    state.fail = new TenantError("last_owner");
    await expect(removeMemberAction("en", "acme", form)).rejects.toThrow("?error=lastOwner");
    state.fail = new Error("boom");
    await expect(removeMemberAction("en", "acme", form)).rejects.toThrow("?error=generic");
  });

  it("neither action reaches the service for a workspace the user is not in", async () => {
    const form = new FormData();
    form.set("userId", VIEWER);
    form.set("role", "admin");
    await expect(changeRoleAction("en", "other", form)).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(removeMemberAction("en", "other", form)).rejects.toThrow("NEXT_NOT_FOUND");
    expect(state.calls.role).toEqual([]);
    expect(state.calls.remove).toEqual([]);
  });

  it("a missing user id in the form is passed on as an empty string, which the service refuses", async () => {
    await expect(removeMemberAction("en", "acme", new FormData())).rejects.toThrow("REDIRECT");
    expect(state.calls.remove).toEqual([[ME, "id-acme", ""]]);
  });

  it("over the limit, neither action reaches the service", async () => {
    limit.ok = false;
    const form = new FormData();
    form.set("userId", VIEWER);
    form.set("role", "admin");
    await expect(changeRoleAction("en", "acme", form)).rejects.toThrow("?error=rateLimited");
    await expect(removeMemberAction("en", "acme", form)).rejects.toThrow("?error=rateLimited");
    expect(state.calls.role).toEqual([]);
    expect(state.calls.remove).toEqual([]);
  });

  it("shows the rate limit message from the URL", async () => {
    const { unmount } = render(await page("acme", "en", "rateLimited"));
    expect(screen.getByRole("alert").textContent).toContain("too fast");
    unmount();
  });
});
