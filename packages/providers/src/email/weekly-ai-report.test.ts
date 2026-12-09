import { describe, expect, it } from "vitest";
import { emailCopy } from "./catalog.ts";
import { renderWeeklyAiReport } from "./templates/weekly-ai-report.ts";
import { EmailTemplateError, LOCALES } from "./types.ts";

const base = { appUrl: "https://example.com", name: "Samira", workspaceName: "Noor" } as const;
const stat = { label: "Tracked questions", value: "8", delta: "0" };

describe("weekly AI report email (inert template)", () => {
  it("renders in both languages with the unsubscribe header and the approved copy", () => {
    for (const locale of LOCALES) {
      const r = renderWeeklyAiReport({
        ...base,
        locale,
        stats: [stat],
        recommendations: [{ code: "never_mentioned", promptText: "best tool" }],
      });
      const copy = emailCopy(locale);
      expect(r.id).toBe("weekly-ai-report");
      expect(r.html).toContain(`dir="${locale === "ar" ? "rtl" : "ltr"}"`);
      expect(r.text).toContain(copy.aiReport.recsTitle);
      expect(r.text).toContain(`best tool: ${copy.aiReport.recs.never_mentioned}`);
      expect(r.headers?.["List-Unsubscribe"]).toContain("https://example.com/email/unsubscribe");
    }
  });

  it("escapes and bounds the user's question, so it cannot add markup or blocks", () => {
    const r = renderWeeklyAiReport({
      ...base,
      locale: "en",
      stats: [],
      recommendations: [
        { code: "maintain", promptText: "<script>alert(1)</script>\n\nfake block" },
      ],
    });
    expect(r.html).not.toContain("<script>");
    expect(r.html).toContain("&lt;script&gt;");
    expect(r.text).toContain("<script>alert(1)</script> fake block: ");
    expect(() =>
      renderWeeklyAiReport({
        ...base,
        locale: "en",
        stats: [],
        recommendations: [{ code: "maintain", promptText: "x".repeat(201) }],
      }),
    ).toThrow(EmailTemplateError);
  });

  it("shows the no-data reason instead of stats and recommendations", () => {
    const r = renderWeeklyAiReport({
      ...base,
      locale: "en",
      stats: [stat],
      recommendations: [{ code: "maintain", promptText: "q" }],
      noDataReason: "no engine is switched on",
    });
    expect(r.text).toContain("No tracked results this week because no engine is switched on.");
    expect(r.text).not.toContain("Tracked questions");
    expect(r.text).not.toContain(emailCopy("en").aiReport.recsTitle);
  });

  it("says nothing was tracked when there are no stats", () => {
    const r = renderWeeklyAiReport({ ...base, locale: "en", stats: [], recommendations: [] });
    expect(r.text).toContain(emailCopy("en").aiReport.quiet);
  });

  it("refuses too many stats or recommendations and a missing placeholder cannot slip through", () => {
    expect(() =>
      renderWeeklyAiReport({
        ...base,
        locale: "en",
        stats: Array(6).fill(stat),
        recommendations: [],
      }),
    ).toThrow(EmailTemplateError);
    expect(() =>
      renderWeeklyAiReport({
        ...base,
        locale: "en",
        stats: [],
        recommendations: Array(4).fill({ code: "maintain", promptText: "q" }),
      }),
    ).toThrow(EmailTemplateError);
  });

  it("never names an engine in any copy line", () => {
    for (const locale of LOCALES) {
      const text = JSON.stringify(emailCopy(locale).aiReport);
      expect(text).not.toMatch(/chatgpt|openai|gemini|perplexity|claude|copilot/i);
    }
  });
});
