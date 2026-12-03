import { fireEvent, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";
import { TrialBanner } from "./trial-banner";

const props = {
  dismissed: false,
  onDismiss: vi.fn(),
  daysLabel: "Free trial: 7 days left",
  remainingLabel: "12",
  meterLabel: "Trial credits",
  seePlans: "See plans",
  seePlansHref: "/en/free-trial",
  closeLabel: "Close",
  limit: "You've reached the trial limit for this feature.",
  upgrade: "Like what you see? Keep it going after your trial.",
  notNow: "Not now",
};

describe("TrialBanner", () => {
  it("has no serious or critical axe violations and does not render when dismissed", async () => {
    const { container, rerender } = render(<TrialBanner {...props} />);
    const results = await axe.run(container);
    const serious = results.violations.filter(
      (item) => item.impact === "serious" || item.impact === "critical",
    );
    expect(serious).toEqual([]);
    expect(container.textContent).toContain("12");
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(props.onDismiss).toHaveBeenCalledTimes(1);
    rerender(<TrialBanner {...props} dismissed />);
    expect(container.textContent).not.toContain("12");
  });
});
