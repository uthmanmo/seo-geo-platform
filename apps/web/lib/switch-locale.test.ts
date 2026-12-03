import { describe, expect, it } from "vitest";
import { localeChangeBody, localeCookie, nativeLanguageName, switchedHref } from "./switch-locale";

describe("locale switch", () => {
  it("keeps the path, query, and hash when the prefix changes", () => {
    expect(switchedHref("/en/app/w/x/audit", "?f[severity]=critical", "#issue-12", "ar")).toBe(
      "/ar/app/w/x/audit?f[severity]=critical#issue-12",
    );
  });

  it("uses native names and no flag", () => {
    expect(nativeLanguageName("ar")).toBe("العربية");
    expect(nativeLanguageName("en")).toBe("English");
    expect(nativeLanguageName("ar")).not.toMatch(/[\u{1F1E6}-\u{1F1FF}]/u);
  });

  it("patches the profile only for a signed-in user", () => {
    expect(localeChangeBody(false, "ar")).toBeNull();
    expect(localeChangeBody(true, "en")).toEqual({ locale: "en" });
  });

  it("writes a year-long SameSite cookie", () => {
    expect(localeCookie("ar", true)).toContain("NEXT_LOCALE=ar");
    expect(localeCookie("ar", true)).toContain("SameSite=Lax");
    expect(localeCookie("ar", true)).toContain("Secure");
    expect(localeCookie("en", false)).not.toContain("Secure");
  });
});
