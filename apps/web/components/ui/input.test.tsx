import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Input } from "./input";

describe("Input", () => {
  it("uses prism tokens, 16px text and the box-sizing that keeps it inside its card", () => {
    render(<Input aria-label="Email" />);
    const el = screen.getByLabelText("Email");
    expect(el).toHaveClass("box-border", "text-base", "border-prism-border", "rounded-prism-input");
  });
  it("forwards props and merges a class", () => {
    render(<Input aria-label="Name" name="name" className="mt-2" />);
    const el = screen.getByLabelText("Name");
    expect(el).toHaveAttribute("name", "name");
    expect(el).toHaveClass("mt-2");
  });
});
