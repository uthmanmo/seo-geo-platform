import { describe, expect, it } from "vitest";
import { formatNumber } from "./format";
import { ARABIC_NEEDS_NATIVE_REVIEW, catalogProblems, flattenMessages } from "./messages";
import { negotiateLocale } from "./negotiate";
import { arabicPluralCategory, formatPlural } from "./plurals";
import { pseudoLocalize } from "./pseudo";
import { translate, translateRaw } from "./translate";

const ARABIC =
  "{n, plural, zero {لا عناصر} one {عنصر واحد} two {عنصران} few {# عناصر} many {# عنصراً} other {# عنصر}}";

describe("catalog", () => {
  it("keeps Arabic flagged for native-speaker review", () => {
    expect(ARABIC_NEEDS_NATIVE_REVIEW).toBe(true);
  });

  it("has 1218 keys in Arabic and English with the same placeholders", () => {
    expect(catalogProblems("ar", "en")).toEqual([]);
    const strings = [...flattenMessages("en").values()].filter(
      (value) => typeof value === "string",
    );
    expect(strings).toHaveLength(1224);
  });
});

describe("negotiateLocale", () => {
  it("follows saved preference, then URL, then Accept-Language, with geo only as a tie-break", () => {
    expect(negotiateLocale({ user: "en", cookie: "ar", url: "ar", acceptLanguage: "ar" })).toBe(
      "en",
    );
    expect(negotiateLocale({ cookie: "ar", url: "en", acceptLanguage: "en" })).toBe("ar");
    expect(negotiateLocale({ url: "en", acceptLanguage: "ar" })).toBe("en");
    expect(negotiateLocale({ cookie: "ar", acceptLanguage: "en" })).toBe("ar");
    expect(negotiateLocale({ acceptLanguage: "en-US,en;q=0.9" })).toBe("en");
    expect(negotiateLocale({ acceptLanguage: "ar,en;q=0.8" })).toBe("ar");
    expect(negotiateLocale({})).toBe("en");
    expect(negotiateLocale({ acceptLanguage: "ja" })).toBe("en");
    expect(negotiateLocale({ geo: "ar" })).toBe("en");
    expect(negotiateLocale({ acceptLanguage: "fr-FR,de;q=0.5" })).toBe("en");
    expect(negotiateLocale({ acceptLanguage: "en;q=0.8, ar;q=0.8", geo: "ar" })).toBe("ar");
    expect(negotiateLocale({ acceptLanguage: "en;q=0.8, ar;q=0.8", geo: "en" })).toBe("en");
    expect(negotiateLocale({ acceptLanguage: "en;q=0.9, ar;q=0.8", geo: "ar" })).toBe("en");
    expect(negotiateLocale({ acceptLanguage: "fr-FR", geo: "ar" })).toBe("en");
    expect(negotiateLocale({ geo: "en" })).toBe("en");
  });
});

describe("Arabic plurals", () => {
  it("renders zero, one, two, few, many, and other", () => {
    expect(arabicPluralCategory(0)).toBe("zero");
    expect(arabicPluralCategory(1)).toBe("one");
    expect(arabicPluralCategory(2)).toBe("two");
    expect(arabicPluralCategory(3)).toBe("few");
    expect(arabicPluralCategory(11)).toBe("many");
    expect(arabicPluralCategory(100)).toBe("other");
    expect(formatPlural(ARABIC, 0, "ar")).toBe("لا عناصر");
    expect(formatPlural(ARABIC, 1, "ar")).toBe("عنصر واحد");
    expect(formatPlural(ARABIC, 2, "ar")).toBe("عنصران");
    expect(formatPlural(ARABIC, 3, "ar")).toBe("3 عناصر");
    expect(formatPlural(ARABIC, 11, "ar")).toBe("11 عنصراً");
    expect(formatPlural(ARABIC, 100, "ar")).toBe("100 عنصر");
  });
});

describe("next-intl translator", () => {
  it("reads catalog keys for both locales", () => {
    expect(translate("en", "nav.skipToContent")).toBe("Skip to main content");
    expect(translate("ar", "nav.skipToContent")).toMatch(/[\u0600-\u06FF]/);
  });
});

describe("AI credit copy (owner-approved Dec 8 20:07)", () => {
  it("says 10 credits for the check and that tracking uses no credits, in both languages", () => {
    for (const lang of ["en", "ar"] as const) {
      const check = translate(lang, "credits.buy.ai");
      const track = translate(lang, "credits.buy.track");
      const limits = translate(lang, "pricing.limits");
      expect(check).toMatch(/10/);
      expect(check).toMatch(/16/);
      expect(check).not.toMatch(/\b5\b/);
      // Owner 2026-12-09 (hybrid model): tracking is a plan quota and uses no credits.
      expect(track).not.toMatch(/\b5\b/);
      expect(track).not.toMatch(/\b8\b/);
      expect(limits).toMatch(/10/);
      expect(translate(lang, "pricing.trackingLimits")).toMatch(/30/);
      expect(translate(lang, "pricing.trackingLimits")).toMatch(/150/);
    }
  });
});

describe("numerals and pseudo-locales", () => {
  it("switches Latin and Arabic-Indic digits", () => {
    expect(formatNumber(3, "en", "latn")).toBe("3");
    expect(formatNumber(3, "ar", "arab")).toBe("٣");
  });

  it("builds en-XA and ar-XB from a source string", () => {
    expect(pseudoLocalize("en-XA", "Rasad").length).toBeGreaterThan("Rasad".length);
    expect(pseudoLocalize("ar-XB", "رصد").startsWith("\u061C")).toBe(true);
  });
});

describe("translateRaw", () => {
  it("keeps placeholders that translate would reject", () => {
    expect(translateRaw("en", "i18n.suggest.title")).toContain("{language}");
    expect(translateRaw("ar", "i18n.suggest.dismiss")).toContain("{current}");
  });
  it("throws for a missing key", () => {
    expect(() => translateRaw("en", "i18n.no.such.key")).toThrow(/no text/);
  });
});
