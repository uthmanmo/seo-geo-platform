import { describe, expect, it } from "vitest";
import { legalPagesApproved, publicSignupOpen } from "./legal";

describe("legal approval gate", () => {
  it("is not approved unless the value is exactly true", () => {
    expect(legalPagesApproved({})).toBe(false);
    expect(legalPagesApproved({ LEGAL_PAGES_APPROVED: "" })).toBe(false);
    expect(legalPagesApproved({ LEGAL_PAGES_APPROVED: "false" })).toBe(false);
    expect(legalPagesApproved({ LEGAL_PAGES_APPROVED: "1" })).toBe(false);
    expect(legalPagesApproved({ LEGAL_PAGES_APPROVED: "TRUE" })).toBe(false);
    expect(legalPagesApproved({ LEGAL_PAGES_APPROVED: "true" })).toBe(true);
  });
  it("closes public sign-up in production until approved", () => {
    expect(publicSignupOpen({ NODE_ENV: "production" })).toBe(false);
    expect(publicSignupOpen({ NODE_ENV: "production", LEGAL_PAGES_APPROVED: "false" })).toBe(false);
    expect(publicSignupOpen({ NODE_ENV: "production", LEGAL_PAGES_APPROVED: "true" })).toBe(true);
  });
  it("leaves sign-up open in development and tests", () => {
    expect(publicSignupOpen({ NODE_ENV: "development" })).toBe(true);
    expect(publicSignupOpen({ NODE_ENV: "test" })).toBe(true);
    expect(publicSignupOpen({})).toBe(true);
  });
});
