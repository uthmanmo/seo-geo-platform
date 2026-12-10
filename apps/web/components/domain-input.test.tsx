import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DomainInput } from "./domain-input";

const labels = {
  label: "Your website",
  placeholder: "example.com",
  submit: "Run",
  invalid: "Enter a website address like example.com.",
};

describe("DomainInput", () => {
  it("shows an inline error and marks the field invalid for a bad entry", () => {
    render(<DomainInput target="/en/login" labels={labels} />);
    const input = screen.getByLabelText("Your website");
    expect(screen.getByRole("alert", { hidden: true }).hasAttribute("hidden")).toBe(true);
    fireEvent.change(input, { target: { value: "not a site" } });
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(screen.getByRole("alert").textContent).toBe(labels.invalid);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toBe("domain-error");
  });
  it("clears the error when the visitor edits the field", () => {
    render(<DomainInput target="/en/login" labels={labels} />);
    const input = screen.getByLabelText("Your website");
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(input.getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(input, { target: { value: "example.com" } });
    expect(input.getAttribute("aria-invalid")).toBe("false");
  });
  it("prefills and keeps the field left-to-right", () => {
    render(<DomainInput target="/ar/login" labels={labels} initial="example.com" />);
    const input = screen.getByLabelText("Your website");
    expect((input as HTMLInputElement).value).toBe("example.com");
    expect(input.getAttribute("dir")).toBe("ltr");
  });
});
