import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppFrame } from "./app-frame";

const items = [
  { href: "/today", label: "Today" },
  { href: "/sites", label: "Sites" },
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

  it("anchors the sidebar to the inline start so RTL puts it on the right", () => {
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "frame.css"), "utf8");
    expect(css).toContain("inset-inline-start: 0");
    expect(css).toContain("max-width: 1023px");
    expect(css).toMatch(/@media \(max-width: 1023px\)[\s\S]*\.ui-tabbar\s*\{\s*display:\s*flex/);
  });
});
