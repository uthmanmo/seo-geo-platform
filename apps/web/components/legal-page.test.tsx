import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LegalPage, legalMetadata } from "./legal-page";

afterEach(() => {
  vi.unstubAllEnvs();
  document.body.innerHTML = "";
});

describe("legal pages", () => {
  it("show the draft banner and noindex until approved", () => {
    vi.stubEnv("LEGAL_PAGES_APPROVED", "");
    render(<LegalPage lang="en" kind="terms" />);
    expect(screen.getByRole("note").textContent).toMatch(/Draft, not approved/);
    expect(legalMetadata("en", "terms").robots).toEqual({ index: false, follow: false });
  });
  it("drop the banner and noindex only when approved", () => {
    vi.stubEnv("LEGAL_PAGES_APPROVED", "true");
    render(<LegalPage lang="en" kind="privacy" />);
    expect(screen.queryByRole("note")).toBeNull();
    expect(legalMetadata("en", "privacy").robots).toBeUndefined();
  });
  it("terms and privacy list their sections with a pending line, no invented text", () => {
    render(<LegalPage lang="en" kind="terms" />);
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(9);
    expect(screen.getAllByText("Text to be added after legal review.")).toHaveLength(9);
    document.body.innerHTML = "";
    render(<LegalPage lang="en" kind="privacy" />);
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(7);
  });
  it("contact says details are not published and has no address or form", () => {
    render(<LegalPage lang="en" kind="contact" />);
    expect(screen.getByText("Contact details will be published here soon.")).toBeTruthy();
    expect(document.querySelector("form, a[href^='mailto:']")).toBeNull();
  });
  it("renders in Arabic", () => {
    render(<LegalPage lang="ar" kind="terms" />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("شروط الاستخدام");
  });
});
