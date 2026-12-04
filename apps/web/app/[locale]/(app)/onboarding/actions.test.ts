import { beforeEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceAction } from "./actions";

const state = { ok: true, created: [] as unknown[][] };

vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));
vi.mock("../../../../lib/session", () => ({
  getSession: () => Promise.resolve({ userId: "u1", emailVerified: true }),
}));
vi.mock("../../../../lib/rate-limits", () => ({
  RULES: { workspaceCreate: { name: "workspace.create" } },
  withinLimit: () => Promise.resolve(state.ok),
}));
vi.mock("../../../../lib/tenancy-service", () => ({
  getWorkspaceService: () => ({
    createWorkspace: (...args: unknown[]) => {
      state.created.push(args);
      return Promise.resolve({ id: "w1" });
    },
  }),
}));

const form = (): FormData => {
  const f = new FormData();
  f.set("name", "Acme");
  f.set("slug", "acme-co");
  return f;
};

describe("createWorkspaceAction", () => {
  beforeEach(() => {
    state.ok = true;
    state.created = [];
  });

  it("creates the workspace within the limit and goes to its page", async () => {
    await expect(createWorkspaceAction("en", { error: null }, form())).rejects.toThrow(
      "REDIRECT /en/w/acme-co/today",
    );
    expect(state.created).toHaveLength(1);
  });

  it("over the limit, creates nothing and says so", async () => {
    state.ok = false;
    expect(await createWorkspaceAction("en", { error: null }, form())).toEqual({
      error: "rateLimited",
    });
    expect(state.created).toEqual([]);
  });
});
