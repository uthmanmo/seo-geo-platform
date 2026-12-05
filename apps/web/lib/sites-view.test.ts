import { describe, expect, it } from "vitest";
import { failureKey, parseResult, siteErrorKey, statusKey } from "./sites-view";

describe("sites view helpers", () => {
  it("maps only known error values", () => {
    expect(siteErrorKey("duplicate")).toBe("sites.duplicate");
    expect(siteErrorKey("rateLimited")).toBe("sites.error.rateLimited");
    expect(siteErrorKey("<script>")).toBeNull();
    expect(siteErrorKey(undefined)).toBeNull();
  });
  it("maps statuses, results and failure codes", () => {
    expect(statusKey("pending")).toBe("sites.status.unverified");
    expect(statusKey("verified")).toBe("sites.status.verified");
    expect(parseResult("failed")).toBe("failed");
    expect(parseResult("x")).toBeNull();
    expect(failureKey("dns_failed")).toBe("sites.verify.failure.dns_failed");
    expect(failureKey("../x")).toBeNull();
  });
});
