import { describe, expect, it } from "vitest";
import { visitorCountry } from "./visitor-country";

describe("visitorCountry", () => {
  it("reads the platform headers in order and normalizes case", () => {
    expect(visitorCountry((n) => (n === "x-vercel-ip-country" ? "SA" : null))).toBe("sa");
    expect(visitorCountry((n) => (n === "cf-ipcountry" ? "eg" : null))).toBe("eg");
  });
  it("prefers x-vercel-ip-country and drops junk", () => {
    expect(
      visitorCountry((n) =>
        n === "x-vercel-ip-country" ? "de" : n === "cf-ipcountry" ? "us" : null,
      ),
    ).toBe("de");
    expect(visitorCountry((n) => (n === "cf-ipcountry" ? "xx1" : null))).toBeNull();
    expect(visitorCountry(() => null)).toBeNull();
    expect(visitorCountry((n) => (n === "x-vercel-ip-country" ? " USA " : null))).toBeNull();
  });
});
