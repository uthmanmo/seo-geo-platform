import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminFrame } from "../../../components/admin-frame";
import type { TrialApiView } from "../../../lib/trial-banner";
import AppLayout from "./layout";

vi.mock("next/navigation", () => ({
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

async function renderLayout(staff: string | undefined) {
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
  });

  it("hides the trial banner when there is no trial data, admin shell still renders", async () => {
    const { container } = await renderLayout("1");
    expect(container.querySelector(BANNER)).toBeNull();
    expect(screen.getByText(MARK)).toBeInTheDocument();
    expect(container.querySelector('a[href^="/en/admin"]')).not.toBeNull();
  });

  it("shows the banner with explicit test data and the admin shell together", async () => {
    state.trial = { daysLeft: 3, remainingLabel: "TEST-LABEL", ended: false, limited: false };
    const { container } = await renderLayout("1");
    expect(container.querySelector(BANNER)).not.toBeNull();
    expect(screen.getByText(MARK)).toBeInTheDocument();
    expect(container.querySelector('a[href^="/en/admin"]')).not.toBeNull();
  });

  it("keeps the staff boundary: a non-staff admin frame still 404s", async () => {
    await expect(renderLayout(undefined)).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
