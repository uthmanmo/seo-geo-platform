import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { fillTrialDays } from "./trial-banner";

const TEMPLATE = "Free trial: {days, plural, one {# day left} other {# days left}}";

describe("trial banner copy", () => {
  it("prints the API day count and does not change it", () => {
    expect(fillTrialDays(TEMPLATE, 1, "en")).toBe("Free trial: 1 day left");
    expect(fillTrialDays(TEMPLATE, 7, "en")).toBe("Free trial: 7 days left");
    // A label without a plural is returned as is (the served label has no day count).
    expect(fillTrialDays("Free trial", 7, "en")).toBe("Free trial");
    const source = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), "trial-banner.ts"),
      "utf8",
    );
    const body = source.slice(source.indexOf("function fillTrialDays"));
    expect(body).not.toMatch(/daysLeft\s*[+\-*/]/);
  });
});
