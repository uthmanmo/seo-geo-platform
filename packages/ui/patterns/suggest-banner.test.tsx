import { fireEvent, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";
import { SuggestBanner } from "./suggest-banner";

describe("SuggestBanner", () => {
  it("has no serious or critical axe violations", async () => {
    const onSwitch = vi.fn();
    const onStay = vi.fn();
    const { container } = render(
      <SuggestBanner
        title="This page is available in العربية."
        switchLabel="Switch"
        stayLabel="Stay in English"
        onSwitch={onSwitch}
        onStay={onStay}
      />,
    );
    const results = await axe.run(container);
    const serious = results.violations.filter(
      (item) => item.impact === "serious" || item.impact === "critical",
    );
    expect(serious).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Switch" }));
    fireEvent.click(screen.getByRole("button", { name: "Stay in English" }));
    expect(onSwitch).toHaveBeenCalledTimes(1);
    expect(onStay).toHaveBeenCalledTimes(1);
  });
});
