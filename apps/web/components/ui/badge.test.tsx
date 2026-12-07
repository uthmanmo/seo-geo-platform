import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Badge } from "./badge";

describe("Badge", () => {
  it("never uses the AA-failing warn or accent-2 colours as text", () => {
    for (const tone of ["neutral", "accent", "danger"] as const) {
      const { container, unmount } = render(<Badge tone={tone}>{"x"}</Badge>);
      const cls = container.firstElementChild?.className ?? "";
      expect(cls).not.toMatch(/text-prism-(warn|accent-2|pink)/);
      unmount();
    }
  });
  it("renders its text and merges a class", () => {
    render(<Badge className="ms-2">{"Verified"}</Badge>);
    expect(screen.getByText("Verified")).toHaveClass("ms-2", "rounded-prism-pill");
  });
});
