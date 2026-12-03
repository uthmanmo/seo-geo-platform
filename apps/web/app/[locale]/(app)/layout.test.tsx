import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AdminFrame } from "../../../components/admin-frame";
import AppLayout from "./layout";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  usePathname: () => "/en/admin",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const MARK = "admin-content";

describe("app layout", () => {
  it("renders the trial banner and the admin shell together", async () => {
    const tree = await AppLayout({
      params: Promise.resolve({ locale: "en" }),
      children: (
        <AdminFrame locale="en" staff="1">
          <h1>{MARK}</h1>
        </AdminFrame>
      ),
    });
    const { container } = render(tree);
    expect(container.querySelector('a[href="/en/free-trial"]')).not.toBeNull();
    expect(screen.getByText(MARK)).toBeInTheDocument();
    expect(container.querySelector('a[href^="/en/admin"]')).not.toBeNull();
    expect(screen.getAllByRole("navigation").length).toBeGreaterThanOrEqual(1);
  });

  it("keeps the staff boundary: a non-staff admin frame still 404s", async () => {
    await expect(
      AppLayout({
        params: Promise.resolve({ locale: "en" }),
        children: (
          <AdminFrame locale="en" staff={undefined}>
            x
          </AdminFrame>
        ),
      }).then((t) => render(t)),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
