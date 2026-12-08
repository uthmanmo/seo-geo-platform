import { describe, expect, it, vi } from "vitest";
import { firstWorkspacePath } from "./first-workspace";

const state: { workspaces: { slug: string }[] } = { workspaces: [] };
vi.mock("./tenancy-service", () => ({
  getWorkspaceService: () => ({
    listWorkspaces: () => Promise.resolve(state.workspaces),
  }),
}));

describe("firstWorkspacePath", () => {
  it("points at the first workspace's segment page", async () => {
    state.workspaces = [{ slug: "acme" }, { slug: "other" }];
    await expect(firstWorkspacePath("u1", "en", "members")).resolves.toBe("/en/w/acme/members");
    await expect(firstWorkspacePath("u1", "ar", "credits")).resolves.toBe("/ar/w/acme/credits");
    await expect(firstWorkspacePath("u1", "en", "settings")).resolves.toBe("/en/w/acme/settings");
  });

  it("falls back to onboarding when there is no workspace", async () => {
    state.workspaces = [];
    await expect(firstWorkspacePath("u1", "en", "members")).resolves.toBe("/en/onboarding");
  });
});
