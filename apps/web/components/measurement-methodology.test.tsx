import { render, screen } from "@testing-library/react";
import { translate } from "@seo-geo/i18n";
import axe from "axe-core";
import { expect, it } from "vitest";
import { MeasurementMethodology } from "./measurement-methodology";

it.each(["ar", "en"] as const)("%s methodology separates evidence and limits", async (lang) => {
  const direction = lang === "ar" ? "rtl" : "ltr";
  const { container } = render(<MeasurementMethodology lang={lang} direction={direction} />);
  expect(screen.getByRole("article")).toHaveAttribute("dir", direction);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
    translate(lang, "methodology.title"),
  );
  expect(screen.getAllByRole("region")).toHaveLength(4);
  for (const key of ["countsBody", "aiBody", "sourcesBody"])
    expect(screen.getByText(translate(lang, `methodology.${key}`))).toBeVisible();
  const report = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
  expect(
    report.violations.filter(({ impact }) => impact === "serious" || impact === "critical"),
  ).toEqual([]);
});
