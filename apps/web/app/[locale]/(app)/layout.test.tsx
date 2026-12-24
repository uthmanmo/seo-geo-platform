import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminFrame } from "../../../components/admin-frame";
import type { TrialApiView } from "../../../lib/trial-banner";
import AppLayout from "./layout";

const session: { value: { userId: string; emailVerified: boolean } | null } = {
  value: { userId: "u1", emailVerified: true },
};
vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve({ get: () => undefined }),
}));
vi.mock("../../../lib/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../lib/session")>()),
  getSession: () => Promise.resolve(session.value),
}));

vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT:${to}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  usePathname: () => "/en/admin",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const state: { trial: TrialApiView | null } = { trial: null };
vi.mock("../../../lib/trial-state", () => ({
  getTrialState: () => Promise.resolve(state.trial),
}));

const MARK = "admin-content";
const BANNER = 'a[href="/en/free-trial"]';

async function renderLayout(staff: boolean) {
  const tree = await AppLayout({
    params: Promise.resolve({ locale: "en" }),
    children: (
      <AdminFrame locale="en" staff={staff}>
        <h1>{MARK}</h1>
      </AdminFrame>
    ),
  });
  return render(tree);
}

describe("app layout", () => {
  beforeEach(() => {
    state.trial = null;
    session.value = { userId: "u1", emailVerified: true };
  });

  it("redirects a signed-out visitor to login and never renders the page", async () => {
    session.value = null;
    await expect(renderLayout(true)).rejects.toThrow("NEXT_REDIRECT:/en/login");
  });

  it("redirects an unverified user to the verify page", async () => {
    session.value = { userId: "u1", emailVerified: false };
    await expect(renderLayout(true)).rejects.toThrow("NEXT_REDIRECT:/en/verify");
  });

  it("shows a log out button to a signed-in user", async () => {
    await renderLayout(true);
    expect(screen.getByRole("button", { name: "Log out" })).toBeInTheDocument();
  });

  it("lists every workspace destination in the sidebar", async () => {
    const { container } = await renderLayout(true);
    for (const href of [
      "/en/today",
      "/en/sites",
      "/en/members",
      "/en/ai-check",
      "/en/ai-prompts",
      "/en/credits",
      "/en/settings",
    ]) {
      expect(container.querySelector(`a[href="${href}"]`), href).not.toBeNull();
    }
  });

  it("hides the trial banner when there is no trial data, admin shell still renders", async () => {
    const { container } = await renderLayout(true);
    expect(container.querySelector(BANNER)).toBeNull();
    expect(screen.getByText(MARK)).toBeInTheDocument();
    expect(container.querySelector('a[href^="/en/admin"]')).not.toBeNull();
  });

  it("shows the banner with explicit test data and the admin shell together", async () => {
    state.trial = { daysLeft: 3, remainingLabel: "TEST-LABEL", ended: false, limited: false };
    const { container } = await renderLayout(true);
    expect(container.querySelector(BANNER)).not.toBeNull();
    expect(screen.getByText(MARK)).toBeInTheDocument();
    expect(container.querySelector('a[href^="/en/admin"]')).not.toBeNull();
  });

  it("keeps the staff boundary: a non-staff admin frame still 404s", async () => {
    await expect(renderLayout(false)).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("passes the palette empty state through as a template and fills in the typed query", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      await renderLayout(true);
      fireEvent.keyDown(window, { key: "k", ctrlKey: true });
      fireEvent.change(screen.getByRole("combobox"), { target: { value: "zzzz" } });
      expect(screen.getByText('No results for "zzzz".')).toBeInTheDocument();
      const formatting = errors.mock.calls.filter((call) =>
        call.some((arg) => String(arg).includes("FORMATTING_ERROR")),
      );
      expect(formatting).toEqual([]);
    } finally {
      errors.mockRestore();
    }
  });
});
