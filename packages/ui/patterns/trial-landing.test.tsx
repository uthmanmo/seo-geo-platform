import { render, screen } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { TrialLandingView } from "./trial-landing";

const copy = {
  title: "See how Google and AI see your business.",
  subtitle: "free for 7 days",
  cta: "Start your free trial",
  noCard: "No card needed",
  cancelAnytime: "Cancel anytime",
  bilingual: "Arabic and English",
  goalTitle: "What do you want to see first?",
  honesty: "We show how we measure.",
  finalCta: "Ready to be found? Start free.",
  limitsTitle: "What the free trial includes",
  limits: ["One site, no card, no time limit.", "Up to 50 pages per audit."],
  login: "Log in",
};

describe("TrialLandingView", () => {
  it("has no serious or critical axe violations and shows no proof numbers", async () => {
    const { container } = render(
      <TrialLandingView
        {...copy}
        ctaHref="/en/signup?trial=1"
        loginHref="/en/login"
        visual={<span role="img" aria-label="Illustration" />}
        goals={[{ id: "google", label: "Google rankings", href: "/en/signup?trial=1&goal=google" }]}
      />,
    );
    const results = await axe.run(container);
    const serious = results.violations.filter(
      (item) => item.impact === "serious" || item.impact === "critical",
    );
    expect(serious).toEqual([]);
    expect(container.querySelector("[data-proof='empty']")?.textContent).toBe("");
    expect(screen.getByRole("heading", { name: copy.limitsTitle })).toBeInTheDocument();
    for (const item of copy.limits) {
      expect(screen.getByText(item)).toBeInTheDocument();
    }
    expect(screen.getByRole("link", { name: copy.cta })).toHaveAttribute(
      "href",
      "/en/signup?trial=1",
    );
  });
});
