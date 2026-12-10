import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LegalPage, legalMetadata } from "./legal-page";
import draftText from "../content/legal-draft-ar.json";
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
  it.each([
    ["en", "terms", "Eligibility and accounts"],
    ["ar", "terms", "الأهلية والحسابات"],
    ["en", "privacy", "Cookies and preferences"],
    ["ar", "privacy", "ملفات تعريف الارتباط والتفضيلات"],
  ] as const)("shows the complete review draft in %s for %s", (lang, kind, heading) => {
    render(<LegalPage lang={lang} kind={kind} />);
    expect(screen.getByRole("heading", { name: heading, level: 2 })).toBeVisible();
    expect(screen.getAllByRole("heading", { level: 2 }).length).toBeGreaterThan(5);
    expect(screen.getByRole("main")).toHaveAttribute("lang", lang);
    expect(screen.getByRole("main")).toHaveAttribute("dir", lang === "ar" ? "rtl" : "ltr");
    expect(screen.queryByText(/Arabic only/i)).toBeNull();
  });
  it("never serves a fill-in marker or a note to the drafter", () => {
    const all = JSON.stringify(draftText);
    expect(all).not.toMatch(/TO FILL/);
    expect(all).not.toMatch(/المستودع|الشيفرة|قبل النشر/);
    expect(draftText.terms.length).toBe(16);
    expect(draftText.privacy.length).toBe(12);
  });
  it("the preserved source JSON still matches the owner draft in docs/legal", () => {
    expect(JSON.parse(renderLegalContent())).toEqual(draftText);
  });
  it.each(["en", "ar"] as const)(
    "structures pending contact channels in %s without contact actions",
    (lang) => {
      render(<LegalPage lang={lang} kind="contact" />);
      expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(3);
      expect(document.querySelector("form, a[href^='mailto:'], a[href^='tel:']")).toBeNull();
    },
  );
  it("renders in Arabic", () => {
    render(<LegalPage lang="ar" kind="terms" />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("شروط الاستخدام");
  });
});
