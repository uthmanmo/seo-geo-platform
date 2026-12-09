import { mkdtemp, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { assertEmailCatalogParity, emailCopy } from "./catalog.ts";
import { writeEmailPreviews } from "./preview.ts";
import { renderInvite } from "./templates/invite.ts";
import { renderVerify } from "./templates/verify.ts";
import { renderTrialEmail } from "./templates/trial.ts";
import { renderWeeklyDigest } from "./templates/weekly-digest.ts";
import { EmailTemplateError, LOCALES, TEMPLATE_IDS } from "./types.ts";
import { absoluteUrl } from "./urls.ts";
import { sampleEmail } from "./preview.ts";

describe("email templates", () => {
  it("keeps Arabic and English email catalogs aligned", () => {
    expect(() => {
      assertEmailCatalogParity();
    }).not.toThrow();
    expect(emailCopy("ar").verify.subject).toContain("رصد");
    expect(emailCopy("en").verify.subject).toContain("Rasad");
  });

  it("renders every template in Arabic (rtl) and English (ltr) with absolute links and no images", () => {
    for (const id of TEMPLATE_IDS) {
      for (const locale of LOCALES) {
        const rendered = sampleEmail(id, locale);
        expect(rendered.subject.length).toBeGreaterThan(0);
        expect(rendered.html).toContain(`lang="${locale}"`);
        expect(rendered.html).toContain(`dir="${locale === "ar" ? "rtl" : "ltr"}"`);
        expect(rendered.html).toContain(
          `<table role="presentation" dir="${locale === "ar" ? "rtl" : "ltr"}"`,
        );
        expect(rendered.html).not.toMatch(/<img\b/i);
        expect(rendered.html).not.toMatch(/https?:\/\/[^"']+\.(png|jpe?g|gif|svg|webp)/i);
        const hrefs = [...rendered.html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
        expect(hrefs.length).toBeGreaterThan(0);
        for (const href of hrefs) {
          expect(href).toMatch(/^https:\/\/example\.com\//);
        }
        expect(rendered.text).toContain("https://example.com/");
        expect(rendered.text).toContain(emailCopy(locale).common.footer.reason);
        if (id === "weekly-digest" || id === "weekly-ai-report" || id === "trial-winback") {
          expect(rendered.headers?.["List-Unsubscribe"]).toContain(
            "https://example.com/email/unsubscribe",
          );
          expect(rendered.html).toContain(emailCopy(locale).common.footer.unsubscribe);
        } else {
          expect(rendered.headers).toBeUndefined();
          expect(rendered.html).not.toContain(emailCopy(locale).common.footer.unsubscribe);
        }
        expect(rendered.text).toMatchSnapshot();
      }
    }
  });

  it("escapes invite messages and rejects over-long or off-origin links", () => {
    const rendered = renderInvite({
      locale: "ar",
      appUrl: "https://example.com",
      name: "سميرة",
      inviter: "<b>Layla</b>",
      inviterEmail: "layla@example.com",
      workspace: "Noor",
      role: "Editor",
      date: "2026-12-10",
      actionPath: "/invite/example-token",
      message: "<script>alert(1)</script>\nsecond line",
    });
    expect(rendered.html).not.toContain("<script>");
    expect(rendered.html).not.toContain("<b>Layla</b>");
    expect(rendered.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(rendered.html).toContain("&lt;b&gt;Layla&lt;/b&gt;");
    expect(rendered.text).toContain("<script>alert(1)</script> second line");

    expect(() =>
      renderInvite({
        locale: "en",
        appUrl: "https://example.com",
        name: "Samira",
        inviter: "Layla",
        inviterEmail: "layla@example.com",
        workspace: "Noor",
        role: "Editor",
        date: "2026-12-10",
        actionPath: "/invite/example-token",
        message: "x".repeat(501),
      }),
    ).toThrow(EmailTemplateError);

    expect(() => absoluteUrl("javascript:alert(1)", "/verify/example-token")).toThrow(
      EmailTemplateError,
    );
    expect(() => absoluteUrl("https://example.com", "//evil.example")).toThrow(EmailTemplateError);
    expect(() => absoluteUrl("https://example.com", "https://evil.example/phish")).toThrow(
      EmailTemplateError,
    );
  });

  it("does not compute digest numbers and skips the unsubscribe on verify", () => {
    const digest = renderWeeklyDigest({
      locale: "en",
      appUrl: "https://example.com",
      name: "Samira",
      siteName: "example.com",
      topChange: "Quiet",
      stats: [{ label: "Pages", value: "10", delta: "+1" }],
      nextAction: "Review the title",
    });
    expect(digest.html).toContain("10");
    expect(digest.html).toContain("+1");
    expect(digest.html).not.toContain("11");
    expect(digest.text).toMatchSnapshot();

    const verify = renderVerify({
      locale: "en",
      appUrl: "https://example.com",
      name: "Samira",
      actionPath: "/verify/example-token",
      hours: 24,
    });
    expect(verify.html).toContain('dir="ltr"');
    expect(verify.text).toContain("https://example.com/verify/example-token");
    expect(verify.text).toMatchSnapshot();
  });

  it("trial subjects carry no day count or end date, and a win-back needs opt-in", () => {
    for (const locale of ["en", "ar"] as const) {
      for (const id of [
        "trial-welcome",
        "trial-midpoint",
        "trial-ending-soon",
        "trial-ended",
      ] as const) {
        const mail = renderTrialEmail({
          id,
          locale,
          appUrl: "https://example.com",
          name: "Samira",
        });
        expect(mail.subject).not.toMatch(/\d|day|يوم|أيام|يومين/iu);
      }
    }
    expect(() =>
      renderTrialEmail({
        id: "trial-winback",
        locale: "en",
        appUrl: "https://example.com",
        name: "Samira",
      }),
    ).toThrow(EmailTemplateError);
  });

  it("writes previews through FileEmailProvider with a text part", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mail-preview-"));
    const paths = await writeEmailPreviews(dir, "noreply@example.com");
    expect(paths).toHaveLength(TEMPLATE_IDS.length * LOCALES.length);
    const names = await readdir(dir);
    const htmlFiles = names.filter((name) => name.endsWith(".html"));
    const textFiles = names.filter((name) => name.endsWith(".txt"));
    expect(htmlFiles).toHaveLength(paths.length);
    expect(textFiles).toHaveLength(paths.length);
    const rtl = await Promise.all(paths.map(async (path) => readFile(path, "utf8")));
    expect(rtl.some((html) => html.includes('dir="rtl"') && html.includes("سميرة"))).toBe(true);
    expect(rtl.some((html) => html.includes('dir="ltr"') && html.includes("Samira"))).toBe(true);
    const digest = rtl.find((html) => html.includes("List-Unsubscribe"));
    expect(digest).toBeDefined();
  });
});
