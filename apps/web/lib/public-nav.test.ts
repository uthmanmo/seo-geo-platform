import { describe, expect, it } from "vitest";
import { footerColumns, publicNav } from "./public-nav";

describe("public nav", () => {
  it("links stay inside the current language", () => {
    for (const lang of ["en", "ar"] as const) {
      const hrefs = [
        ...publicNav(lang).map((item) => item.href),
        ...footerColumns(lang).flatMap((column) => column.links.map((link) => link.href)),
      ];
      expect(hrefs.length).toBeGreaterThan(0);
      for (const href of hrefs) expect(href.startsWith(`/${lang}/`)).toBe(true);
    }
  });
  it("header lists pages that exist today, no Features or Free tools yet", () => {
    expect(publicNav("en").map((item) => item.key)).toEqual(["mcp", "pricing"]);
  });
  it("footer has product and legal columns with the four legal pages", () => {
    const [product, legal] = footerColumns("en");
    expect(product?.key).toBe("product");
    expect(legal?.links.map((link) => link.key)).toEqual([
      "terms",
      "privacy",
      "contact",
      "crawler",
    ]);
  });
});
