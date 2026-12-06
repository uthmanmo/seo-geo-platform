import { describe, expect, it } from "vitest";
import { localeRedirect } from "./locale-redirect";

describe("locale redirect", () => {
  it("sends a visitor with no language signal to English, the default (owner decision 2026-12-06)", () => {
    expect(localeRedirect({ pathname: "/" })?.pathname).toBe("/en");
    expect(localeRedirect({ pathname: "/free-trial", geo: "ar" })?.pathname).toBe("/en/free-trial");
  });

  it("still sends an Arabic browser to Arabic", () => {
    expect(localeRedirect({ pathname: "/", acceptLanguage: "ar-SA,ar;q=0.9" })?.pathname).toBe(
      "/ar",
    );
  });

  it("sends a Latin-only first visit to English because French is not enabled", () => {
    expect(localeRedirect({ pathname: "/", acceptLanguage: "fr-FR,fr;q=0.9" })?.pathname).toBe(
      "/en",
    );
  });

  it("lets the saved cookie beat Accept-Language", () => {
    expect(
      localeRedirect({
        pathname: "/",
        cookie: "ar",
        acceptLanguage: "en",
      })?.pathname,
    ).toBe("/ar");
  });

  it("does not redirect an explicit locale prefix", () => {
    expect(
      localeRedirect({ pathname: "/en/pricing", cookie: "ar", acceptLanguage: "ar" }),
    ).toBeNull();
  });

  it("does not redirect a known crawler", () => {
    expect(
      localeRedirect({
        pathname: "/",
        acceptLanguage: "en",
        geo: "ar",
        userAgent: "Mozilla/5.0 (compatible; Googlebot/2.1)",
      }),
    ).toBeNull();
  });

  it("uses geo only to break an Accept-Language tie", () => {
    expect(
      localeRedirect({
        pathname: "/pricing",
        acceptLanguage: "en;q=0.8, ar;q=0.8",
        geo: "ar",
      })?.pathname,
    ).toBe("/ar/pricing");
  });
  it("never redirects API paths", () => {
    expect(localeRedirect({ pathname: "/api/auth/login", acceptLanguage: "ar" })).toBeNull();
  });
});
