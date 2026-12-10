import { render, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PublicFooter } from "./public-footer";

describe("public footer destinations", () => {
  it.each([
    ["en", "Sample report"],
    ["ar", "تقرير نموذجي"],
  ] as const)("links to the sample and home in %s without adding a signup CTA", (lang, label) => {
    const { getByRole } = render(<PublicFooter lang={lang} controls={null} logo={<>Rasad</>} />);
    const footer = within(getByRole("contentinfo"));
    expect(footer.getByRole("link", { name: label })).toHaveAttribute(
      "href",
      `/${lang}/sample-report`,
    );
    expect(footer.getByRole("link", { name: "Rasad" })).toHaveAttribute("href", `/${lang}`);
    expect(footer.getAllByRole("link").map((link) => link.getAttribute("href"))).not.toContain(
      `/${lang}/free-trial`,
    );
  });
});
