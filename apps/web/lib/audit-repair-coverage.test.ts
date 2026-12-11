// @vitest-environment node
import { FINDING_META, messageKeyFor } from "@seo-geo/core/audit-report";
import { flattenMessages } from "@seo-geo/i18n";
import { describe, expect, it } from "vitest";

const codes = [...Object.keys(FINDING_META), "http_status_404", "http_status_503", "fetch_timeout"];

describe("audit repair guide coverage", () => {
  it.each(["ar", "en"] as const)(
    "%s has explanation and repair guidance for every supported finding group",
    (locale) => {
      const messages = flattenMessages(locale);
      const missing: string[] = [];
      for (const code of codes) {
        const finding = messageKeyFor(code);
        const prefix = finding.replace("audit.finding.", "audit.guide.");
        if (finding === "audit.finding.unknown" || prefix === finding) missing.push(code);
        for (const key of [finding, `${prefix}.why`, `${prefix}.fix`]) {
          const copy = messages.get(key);
          if (typeof copy !== "string" || copy.trim() === "" || copy === key) missing.push(key);
        }
      }
      expect(missing).toEqual([]);
    },
  );

  it("keeps unknown evidence separate from the specific diagnosis groups", () => {
    expect(messageKeyFor("unrecognized_fixture_code")).toBe("audit.finding.unknown");
  });
});
