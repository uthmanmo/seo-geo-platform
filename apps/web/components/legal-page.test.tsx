import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LegalPage, legalMetadata } from "./legal-page";
import draftText from "../content/legal-draft-ar.json";
// @ts-expect-error plain script without types
import { render as renderLegalContent } from "../../../scripts/build-legal-content.mjs";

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
  it("terms and privacy show the owner draft sections in Arabic, with a pending line when empty", () => {
    render(<LegalPage lang="en" kind="terms" />);
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(draftText.terms.length);
    const empty = draftText.terms.filter((s) => s.paragraphs.length === 0).length;
    expect(screen.getAllByText("سيُضاف النص بعد المراجعة القانونية.")).toHaveLength(empty);
    expect(document.querySelector("[lang='ar'][dir='rtl']")).not.toBeNull();
    expect(screen.getByText(/Arabic only/i)).toBeTruthy();
    document.body.innerHTML = "";
    render(<LegalPage lang="en" kind="privacy" />);
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(draftText.privacy.length);
  });
  it("never serves a fill-in marker or a note to the drafter", () => {
    const all = JSON.stringify(draftText);
    expect(all).not.toMatch(/TO FILL/);
    expect(all).not.toMatch(/المستودع|الشيفرة|قبل النشر/);
    expect(draftText.terms.length).toBe(16);
    expect(draftText.privacy.length).toBe(12);
  });
  it("the served text matches the owner draft in docs/legal", () => {
    expect(JSON.parse(renderLegalContent())).toEqual(draftText);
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
