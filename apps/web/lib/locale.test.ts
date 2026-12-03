import { describe, expect, it } from "vitest";
import { resolveLocale } from "./locale.js";

describe("resolveLocale", () => {
  it("sets Arabic as the RTL default locale", () => {
    expect(resolveLocale("ar")).toEqual({ lang: "ar", dir: "rtl" });
  });

  it("sets English as LTR", () => {
    expect(resolveLocale("en")).toEqual({ lang: "en", dir: "ltr" });
  });

  it("rejects unknown locales", () => {
    expect(resolveLocale("fr")).toBeNull();
  });
});
