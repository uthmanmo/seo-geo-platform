// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Notice, PageFrame, Section } from "./card";
import { Select } from "./select";

describe("page building blocks", () => {
  it("PageFrame renders one h1 and Section links its heading to the region", () => {
    render(
      <PageFrame title="Settings">
        <Section id="profile" title="Profile" hint="Your details">
          <p>{"body"}</p>
        </Section>
      </PageFrame>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Profile" })).toBeTruthy();
    expect(screen.getByText("Your details")).toBeTruthy();
  });

  it("Notice uses alert for errors and status for confirmations", () => {
    render(
      <>
        <Notice tone="error">{"bad"}</Notice>
        <Notice tone="ok">{"saved"}</Notice>
      </>,
    );
    expect(screen.getByRole("alert").textContent).toBe("bad");
    expect(screen.getByRole("status").textContent).toBe("saved");
  });

  it("Select keeps the native element and merges classes", () => {
    render(
      <Select aria-label="Language" className="w-40">
        <option>{"en"}</option>
      </Select>,
    );
    const el = screen.getByRole("combobox", { name: "Language" });
    expect(el.className).toContain("w-40");
    expect(el.className).toContain("border-prism-border");
  });
});
