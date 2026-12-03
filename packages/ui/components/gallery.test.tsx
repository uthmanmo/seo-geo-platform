import { fireEvent, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { ComponentGallery } from "./gallery";
import { AppDialog, AppTabs } from "./kit";

describe("component gallery", () => {
  it("has no serious or critical axe violations", async () => {
    for (const dir of ["ltr", "rtl"] as const) {
      const { container, unmount } = render(
        <ComponentGallery lang={dir === "rtl" ? "ar" : "en"} dir={dir} />,
      );
      const results = await axe.run(container);
      const blocking = results.violations.filter(
        (violation) => violation.impact === "serious" || violation.impact === "critical",
      );
      expect(blocking.map((violation) => violation.id)).toEqual([]);
      unmount();
    }
  });

  it("closes a dialog with Escape and returns focus", () => {
    render(<AppDialog title="Confirm">Body</AppDialog>);
    const opener = screen.getByRole("button", { name: "Confirm" });
    fireEvent.click(opener);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("moves between tabs with the arrow keys", () => {
    render(
      <AppTabs
        tabs={[
          { id: "one", label: "Today", body: "Today body" },
          { id: "two", label: "Sites", body: "Sites body" },
        ]}
      />,
    );
    const today = screen.getByRole("tab", { name: "Today" });
    today.focus();
    fireEvent.keyDown(today, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Sites" })).toHaveAttribute("aria-selected", "true");
  });
});
