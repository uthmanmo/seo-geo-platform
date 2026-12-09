import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AiCheckPage from "./page";

const state: { role: string; live: boolean; checks: unknown[] | Error } = {
  role: "admin",
  live: false,
  checks: [],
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
vi.mock("./actions", () => ({ submitAiCheckAction: () => Promise.resolve() }));
vi.mock("../../../../../../lib/ai-check-service", () => ({
  listAiChecks: () =>
    state.checks instanceof Error ? Promise.reject(state.checks) : Promise.resolve(state.checks),
}));
vi.mock("@seo-geo/providers", async (orig) => ({
  ...(await orig<typeof import("@seo-geo/providers")>()),
  isAiVisibilityLiveEnabled: () => state.live,
}));

const check = (extra: object = {}) => ({
  checkId: "c1",
  prompt: "best shoe store",
  target: "acme",
  requested: 3,
  returned: 3,
  mentioned: 2,
  charged: 10,
  sources: [
    { url: "https://news.example.test/a", title: "News" },
    { url: "https://b.example.test/x" },
  ],
  partial: false,
  ...extra,
});

async function show(lang = "en", query: { error?: string; notice?: string } = {}) {
  render(
    await AiCheckPage({
      params: Promise.resolve({ locale: lang, ws: "acme" }),
      searchParams: Promise.resolve(query),
    }),
  );
}

beforeEach(() => {
  document.body.innerHTML = "";
  state.role = "admin";
  state.live = false;
  state.checks = [];
});

describe("AI check page", () => {
  it("switch off: says not live and disables the form", async () => {
    await show();
    expect(screen.getByText(/not live yet/i)).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Check now" }).disabled).toBe(
      true,
    );
    expect(screen.getByText("Credits per check: 10")).toBeTruthy();
    expect(screen.getByText("No checks yet.")).toBeTruthy();
  });

  it("switch on: the form is enabled for an admin", async () => {
    state.live = true;
    await show();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Check now" }).disabled).toBe(
      false,
    );
  });

  it("a viewer gets no form", async () => {
    state.role = "viewer";
    await show();
    expect(screen.queryByRole("button", { name: "Check now" })).toBeNull();
    expect(screen.getByText("Only owners and admins can run a check.")).toBeTruthy();
  });

  it("shows a result with mentions, credits and source links, and no engine name", async () => {
    state.checks = [check()];
    await show();
    expect(screen.getByText(/2 of 3/)).toBeTruthy();
    expect(screen.getByText("Credits used: 10")).toBeTruthy();
    const link = screen.getByRole("link", { name: "News" });
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(screen.getByRole("link", { name: "b.example.test" })).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/openai|gpt|fake|model/i);
  });

  it("a partial result says the charge is in proportion", async () => {
    state.checks = [check({ returned: 2, charged: 7, partial: true })];
    await show();
    expect(screen.getByText(/2 of 3/)).toBeTruthy();
    expect(screen.getByText(/in proportion/i)).toBeTruthy();
  });

  it("shows an error code as its message, and ignores an unknown one", async () => {
    await show("en", { error: "monthly_check_limit" });
    expect(screen.getByText(/this month's check limit/i)).toBeTruthy();
    document.body.innerHTML = "";
    await show("en", { error: "<script>" });
    expect(screen.queryByText(/limit/i)).toBeNull();
  });

  it("renders in Arabic", async () => {
    state.checks = [check()];
    await show("ar");
    expect(screen.getByRole("button", { name: "افحص الآن" })).toBeTruthy();
    expect(screen.getByText(/2 من 3/)).toBeTruthy();
  });

  it("a list read failure shows the generic error", async () => {
    state.checks = new Error("db");
    await show();
    expect(screen.getByText("Something went wrong. Try again.")).toBeTruthy();
  });
});
