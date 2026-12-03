import { describe, expect, it } from "vitest";
import { fillName, nativeLanguageName, suggestLocale, swapLocale } from "./locale-suggest";

describe("locale suggestion", () => {
  it("suggests the saved locale only when the page prefix differs", () => {
    expect(suggestLocale("ar", "en")).toBe("ar");
    expect(suggestLocale("en", "en")).toBeNull();
    expect(suggestLocale(null, "ar")).toBeNull();
    expect(suggestLocale("fr", "en")).toBeNull();
  });

  it("keeps the rest of the path and fills the language name", () => {
    expect(swapLocale("/en/pricing", "ar")).toBe("/ar/pricing");
    expect(fillName("This page is available in {language}.", "العربية")).toBe(
      "This page is available in العربية.",
    );
    expect(nativeLanguageName("ar")).toBe("العربية");
  });
});
