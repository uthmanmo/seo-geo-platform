import { mkdir } from "node:fs/promises";
import { FileEmailProvider } from "../file-email-provider.ts";
import {
  LOCALES,
  TEMPLATE_IDS,
  type Locale,
  type RenderedEmail,
  type TemplateId,
} from "./types.ts";
import { renderEmailChanged } from "./templates/email-changed.ts";
import { renderInvite } from "./templates/invite.ts";
import { renderLockout } from "./templates/lockout.ts";
import { renderNewSignIn } from "./templates/new-signin.ts";
import { renderPasswordChanged } from "./templates/password-changed.ts";
import { renderReset } from "./templates/reset.ts";
import { renderSignupExisting } from "./templates/signup-existing.ts";
import { renderVerify } from "./templates/verify.ts";
import { renderTrialEmail } from "./templates/trial.ts";
import { renderWeeklyDigest } from "./templates/weekly-digest.ts";
import { renderWeeklyAiReport } from "./templates/weekly-ai-report.ts";

const APP_URL = "https://example.com";

export function sampleEmail(id: TemplateId, locale: Locale): RenderedEmail {
  const name = locale === "ar" ? "سميرة" : "Samira";
  switch (id) {
    case "verify":
      return renderVerify({
        locale,
        appUrl: APP_URL,
        name,
        actionPath: "/verify/example-token",
        hours: 24,
      });
    case "reset":
      return renderReset({
        locale,
        appUrl: APP_URL,
        name,
        actionPath: "/reset/example-token",
        minutes: 30,
      });
    case "invite":
      return renderInvite({
        locale,
        appUrl: APP_URL,
        name,
        inviter: locale === "ar" ? "ليلى" : "Layla",
        inviterEmail: "layla@example.com",
        workspace: locale === "ar" ? "ورشة النور" : "Noor Studio",
        role: locale === "ar" ? "محررة" : "Editor",
        date: "2026-12-10",
        actionPath: "/invite/example-token",
        message:
          locale === "ar"
            ? "نحتاج رأيك في الصفحة الرئيسية."
            : "We would like your eye on the homepage.",
      });
    case "signup-existing":
      return renderSignupExisting({ locale, appUrl: APP_URL, name });
    case "lockout":
      return renderLockout({
        locale,
        appUrl: APP_URL,
        name,
        date: "2026-12-03",
        approxLocation: locale === "ar" ? "الرياض" : "Riyadh",
        minutes: 15,
        actionPath: "/forgot",
      });
    case "new-signin":
      return renderNewSignIn({
        locale,
        appUrl: APP_URL,
        name,
        device: "Firefox",
        approxLocation: locale === "ar" ? "جدة" : "Jeddah",
        time: "2026-12-03T09:00:00Z",
        actionPath: "/forgot",
      });
    case "password-changed":
      return renderPasswordChanged({ locale, appUrl: APP_URL, name, date: "2026-12-03" });
    case "email-changed":
      return renderEmailChanged({
        locale,
        appUrl: APP_URL,
        name,
        newEmail: "new@example.com",
      });
    case "trial-welcome":
    case "trial-midpoint":
    case "trial-ended":
      return renderTrialEmail({ id, locale, appUrl: APP_URL, name });
    case "trial-ending-soon":
      return renderTrialEmail({ id, locale, appUrl: APP_URL, name });
    case "trial-winback":
      return renderTrialEmail({ id, locale, appUrl: APP_URL, name, marketingOptIn: true });
    case "weekly-digest":
      return renderWeeklyDigest({
        locale,
        appUrl: APP_URL,
        name,
        siteName: "example.com",
        topChange: locale === "ar" ? "لا تغيير كبير هذا الأسبوع." : "No large change this week.",
        stats: [
          {
            label: locale === "ar" ? "صفحات مفحوصة" : "Pages checked",
            value: "12",
            delta: "0",
          },
        ],
        nextAction: locale === "ar" ? "راجع عنوان الصفحة الرئيسية." : "Review the homepage title.",
      });
    case "weekly-ai-report":
      return renderWeeklyAiReport({
        locale,
        appUrl: APP_URL,
        name,
        workspaceName: locale === "ar" ? "ورشة النور" : "Noor Studio",
        stats: [
          {
            label: locale === "ar" ? "أسئلة متتبَّعة" : "Tracked questions",
            value: "8",
            delta: "0",
          },
        ],
        recommendations: [
          {
            code: "lost_visibility",
            promptText: locale === "ar" ? "أفضل أداة سيو بالعربية" : "best Arabic SEO tool",
          },
        ],
      });
    default: {
      const neverId: never = id;
      throw new Error(`unknown template ${String(neverId)}`);
    }
  }
}

export function sampleEmails(): RenderedEmail[] {
  const rendered: RenderedEmail[] = [];
  for (const id of TEMPLATE_IDS) {
    for (const locale of LOCALES) rendered.push(sampleEmail(id, locale));
  }
  return rendered;
}

/** Writes HTML through FileEmailProvider and a sibling .txt part. Returns the HTML paths. */
export async function writeEmailPreviews(dir: string, from: string): Promise<string[]> {
  await mkdir(dir, { recursive: true });
  const provider = new FileEmailProvider({ dir, from });
  const paths: string[] = [];
  for (const message of sampleEmails()) {
    const headers = message.headers;
    const result = await provider.send({
      to: "person@example.com",
      subject: message.subject,
      html: message.html,
      text: message.text,
      ...(headers === undefined ? {} : { headers }),
    });
    paths.push(result.path);
  }
  return paths;
}
