import { describe, expect, it } from "vitest";
import { usesPublicHeader } from "./site-header";

describe("usesPublicHeader", () => {
  it("shows the page header on public and auth pages", () => {
    for (const p of [
      "/en",
      "/ar/login",
      "/en/signup",
      "/ar/free-trial",
      "/en/verify/abc",
      "/en/terms",
      "/ar/privacy",
      "/en/contact",
      "/ar/crawler",
      "/en/sample-report",
    ]) {
      expect(usesPublicHeader(p)).toBe(true);
    }
  });
  it("hides it inside the signed-in shell, which has its own header", () => {
    for (const p of ["/en/today", "/ar/w/demo/sites", "/en/onboarding", "/en/admin/jobs"]) {
      expect(usesPublicHeader(p)).toBe(false);
    }
  });
});
