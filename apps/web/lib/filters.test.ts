import { describe, expect, it } from "vitest";
import { readFilter, withFilter, withoutFilter } from "./filters";

describe("URL filters", () => {
  it("writes and clears a bracket filter without dropping the sort", () => {
    const filtered = withFilter("?sort=-createdAt", "status", "active");
    expect(filtered).toContain("f%5Bstatus%5D=active");
    expect(filtered).toContain("sort=-createdAt");
    expect(readFilter(filtered, "status")).toBe("active");
    expect(withoutFilter(filtered, "status")).toBe("?sort=-createdAt");
  });
});
