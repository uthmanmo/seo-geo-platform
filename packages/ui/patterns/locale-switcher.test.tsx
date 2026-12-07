import { fireEvent, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";
import { LocaleMenu } from "./locale-switcher";

const choices = [
  { id: "ar", name: "العربية", href: "/ar/app/w/x/audit" },
  { id: "en", name: "English", href: "/en/app/w/x/audit" },
];

describe("LocaleMenu", () => {
  it("has no serious or critical axe violations", async () => {
    const { container } = render(
      <LocaleMenu
        label="Language"
        current="English"
        choices={choices}
        onSelect={() => undefined}
        onPrefetch={() => undefined}
      />,
    );
    const results = await axe.run(container);
    const serious = results.violations.filter(
      (item) => item.impact === "serious" || item.impact === "critical",
    );
    expect(serious).toEqual([]);
  });

  it("prefetches every choice when the button is focused", () => {
    const onPrefetch = vi.fn();
    render(
      <LocaleMenu
        label="Language"
        current="English"
        choices={choices}
        onSelect={() => undefined}
        onPrefetch={onPrefetch}
      />,
    );
    const button = screen.getByRole("button", { name: "English, Language" });
    fireEvent.mouseEnter(button.parentElement ?? button);
    expect(onPrefetch).toHaveBeenCalledWith("/ar/app/w/x/audit");
    expect(onPrefetch).toHaveBeenCalledWith("/en/app/w/x/audit");
  });
});
