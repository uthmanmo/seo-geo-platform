import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppFrame } from "./app-frame";

const items = [
  { href: "/en/today", label: "Today" },
  { href: "/en/sites", label: "Sites" },
];

describe("AppFrame", () => {
  it("puts the skip link first and exposes landmarks", () => {
    const { container } = render(
      <AppFrame items={items} labels={{ skip: "Skip", collapse: "Collapse", expand: "Expand" }}>
        <p>Body</p>
      </AppFrame>,
    );
    const skip = container.querySelector("a.skip");
    expect(skip).toBe(container.querySelector("a, button, input, [href], [tabindex]"));
    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getAllByRole("navigation").length).toBeGreaterThan(0);
    expect(screen.getByRole("main")).toBeInTheDocument();
  });

  it("persists the collapsed sidebar", () => {
    render(
      <AppFrame items={items} labels={{ skip: "Skip", collapse: "Collapse", expand: "Expand" }}>
        <p>Body</p>
      </AppFrame>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Collapse" }));
    expect(window.localStorage.getItem("rasad.sidebar.collapsed")).toBe("1");
    expect(screen.getByRole("navigation", { name: "Primary" })).toHaveAttribute(
      "data-collapsed",
      "true",
    );
  });

  it("sits at the inline start (right in RTL) and becomes a tab bar under 900px", () => {
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "frame.css"), "utf8");
    // Spec change (v4): breakpoint 1023px -> 900px. The sidebar is the first grid column, so the
    // browser puts it at the inline start with no per-direction rules.
    expect(css).toMatch(/grid-template-columns:\s*auto 1fr/);
    expect(css).not.toMatch(/\b(left|right)\s*:|margin-(left|right)|padding-(left|right)/);
    expect(css).toMatch(/@media \(max-width: 899px\)[\s\S]*\.ui-tabbar\s*\{\s*display:\s*flex/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
  });

  it("marks the current page in both navs", () => {
    window.history.pushState({}, "", "/en/sites/abc");
    render(
      <AppFrame items={items} labels={{ skip: "Skip", collapse: "Collapse", expand: "Expand" }}>
        <p>Body</p>
      </AppFrame>,
    );
    const here = screen.getAllByRole("link", { name: "Sites" });
    expect(here).toHaveLength(2);
    for (const link of here) expect(link).toHaveAttribute("aria-current", "page");
  });
});
