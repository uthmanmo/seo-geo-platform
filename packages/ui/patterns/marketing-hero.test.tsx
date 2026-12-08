import { render, screen } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { MarketingHero } from "./marketing-hero";

describe("MarketingHero", () => {
  it("has no serious or critical axe violations", async () => {
    const { container } = render(
      <MarketingHero
        brand={<bdi>رصد</bdi>}
        title="See how Google and AI see your business."
        actions={
          <>
            <a href="/en/signup">Start free</a>
            <a href="/en/signup">Check your site</a>
          </>
        }
        visual={<span role="img" aria-label="Illustration" />}
      />,
    );
    const results = await axe.run(container);
    const serious = results.violations.filter(
      (item) => item.impact === "serious" || item.impact === "critical",
    );
    expect(serious).toEqual([]);
    expect(screen.getByRole("link", { name: "Start free" })).toHaveAttribute("href", "/en/signup");
  });
});
