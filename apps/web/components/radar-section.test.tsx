import { render, screen } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { RadarSection } from "./radar-section";

describe("RadarSection", () => {
  for (const lang of ["en", "ar"] as const) {
    it(`${lang}: labelled examples, working links, no serious axe violations`, async () => {
      const { container } = render(
        <RadarSection
          lang={lang}
          signupHref={`/${lang}/login`}
          liveDemoHref={`/${lang}/sample-report`}
        />,
      );
      expect(screen.getAllByText(lang === "en" ? "Example" : "مثال")).toHaveLength(3);
      const hrefs = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
      expect(hrefs).toEqual([`/${lang}/login`, `/${lang}/sample-report`]);
      expect(screen.getByRole("heading", { level: 2 })).toBeTruthy();
      const results = await axe.run(container);
      const serious = results.violations.filter(
        (item) => item.impact === "serious" || item.impact === "critical",
      );
      expect(serious).toEqual([]);
    });
  }
});
