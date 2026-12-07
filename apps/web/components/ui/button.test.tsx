// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "./button";

describe("Button", () => {
  it("primary is solid accent with the on-accent text color, never the gradient", () => {
    render(<Button>{"Run audit"}</Button>);
    const el = screen.getByRole("button", { name: "Run audit" });
    expect(el.className).toContain("bg-prism-accent");
    expect(el.className).toContain("text-prism-on-accent");
    expect(el.className).not.toContain("gradient");
    expect(el.getAttribute("type")).toBe("button");
  });

  it("a later class wins over the variant (tailwind-merge)", () => {
    render(<Button className="bg-prism-danger">{"Delete"}</Button>);
    const el = screen.getByRole("button", { name: "Delete" });
    expect(el.className).toContain("bg-prism-danger");
    expect(el.className).not.toContain("bg-prism-accent");
  });

  it("turns animation off for reduced motion", () => {
    render(<Button>{"Go"}</Button>);
    expect(screen.getByRole("button").className).toContain("motion-reduce:active:scale-100");
  });

  it("asChild styles the child element, for example a link", () => {
    render(
      <Button asChild variant="secondary">
        <a href="/sites">{"Sites"}</a>
      </Button>,
    );
    const el = screen.getByRole("link", { name: "Sites" });
    expect(el.className).toContain("border-prism-border");
  });
});
