import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AiPromptsPage from "./page";

const state: { role: string; live: boolean; data: unknown } = {
  role: "admin",
  live: false,
  data: null,
};

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("../../../../../../lib/workspace-context", () => ({
  getWorkspaceContext: () =>
    Promise.resolve({ userId: "u", workspaceId: "w", slug: "acme", role: state.role }),
}));
vi.mock("../../../../../../lib/settings-data", () => ({
  readNumbering: () => Promise.resolve("latn"),
}));
vi.mock("./actions", () => ({
  addPromptAction: () => Promise.resolve(),
  setPromptActiveAction: () => Promise.resolve(),
}));
vi.mock("../../../../../../lib/ai-prompts-service", () => ({
  loadPrompts: () =>
    state.data instanceof Error ? Promise.reject(state.data) : Promise.resolve(state.data),
}));
vi.mock("@seo-geo/providers", async (orig) => ({
  ...(await orig<typeof import("@seo-geo/providers")>()),
  isAiVisibilityLiveEnabled: () => state.live,
}));

const overview = (extra: object = {}) => ({
  limit: 30,
  used: 1,
  prompts: [
    {
      id: "p1",
      prompt: "best shoe store",
      target: "acme",
      active: true,
      weeks: [
        { week: "2026-W50", mentioned: 2, returned: 3 },
        { week: "2026-W49", mentioned: 0, returned: 3 },
      ],
    },
  ],
  ...extra,
});

async function show(lang = "en", query: { error?: string; notice?: string } = {}) {
  render(
    await AiPromptsPage({
      params: Promise.resolve({ locale: lang, ws: "acme" }),
      searchParams: Promise.resolve(query),
    }),
  );
}

beforeEach(() => {
  document.body.innerHTML = "";
  state.role = "admin";
  state.live = false;
  state.data = overview();
});

describe("tracked prompts page", () => {
  it("shows usage, the prompt, its weekly history, and no engine name", async () => {
    await show();
    expect(screen.getByText("1 of 30 prompts in use")).toBeTruthy();
    expect(screen.getByText("best shoe store")).toBeTruthy();
    expect(screen.getByText("Week 50: mentioned in 2 of 3 answers")).toBeTruthy();
    expect(screen.getByText(/not switched on yet/i)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/openai|gpt|fake|model/i);
  });
  it("an admin can add and pause; a viewer gets neither", async () => {
    await show();
    expect(screen.getByRole("button", { name: "Add prompt" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pause" })).toBeTruthy();
    document.body.innerHTML = "";
    state.role = "viewer";
    await show();
    expect(screen.queryByRole("button", { name: "Add prompt" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Pause" })).toBeNull();
  });
  it("a paused prompt offers resume; an empty history says when the first check runs", async () => {
    state.data = overview({
      prompts: [{ id: "p2", prompt: "q two", target: "acme", active: false, weeks: [] }],
      used: 0,
    });
    await show();
    expect(screen.getByText("Paused")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Resume" })).toBeTruthy();
    expect(screen.getByText(/first check runs in the next weekly pass/i)).toBeTruthy();
  });
  it("a basic plan says tracking is not included and hides the form", async () => {
    state.data = overview({ limit: 0, used: 0, prompts: [] });
    await show();
    expect(screen.getByText("Weekly tracking is not part of your current plan.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add prompt" })).toBeNull();
  });
  it("shows an error code as its message and ignores an unknown one", async () => {
    await show("en", { error: "prompt_limit" });
    expect(screen.getByText(/reached the prompt limit/i)).toBeTruthy();
    document.body.innerHTML = "";
    await show("en", { error: "<script>" });
    expect(screen.queryByText(/prompt limit/i)).toBeNull();
  });
  it("renders in Arabic", async () => {
    await show("ar");
    expect(screen.getByRole("button", { name: "إضافة السؤال" })).toBeTruthy();
    expect(screen.getByText(/ذُكرت العلامة في 2 من 3/)).toBeTruthy();
  });
  it("a read failure shows the generic error", async () => {
    state.data = new Error("db");
    await show();
    expect(screen.getByText("Something went wrong. Try again.")).toBeTruthy();
  });
});
