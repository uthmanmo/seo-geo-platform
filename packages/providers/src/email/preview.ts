import { mkdir } from "node:fs/promises";
import { FileEmailProvider } from "../file-email-provider.js";
import {
  LOCALES,
  TEMPLATE_IDS,
  type Locale,
  type RenderedEmail,
  type TemplateId,
} from "./types.js";
import { renderEmailChanged } from "./templates/email-changed.js";
import { renderInvite } from "./templates/invite.js";
import { renderLockout } from "./templates/lockout.js";
import { renderNewSignIn } from "./templates/new-signin.js";
import { renderPasswordChanged } from "./templates/password-changed.js";
import { renderReset } from "./templates/reset.js";
import { renderSignupExisting } from "./templates/signup-existing.js";
import { renderVerify } from "./templates/verify.js";
import { renderTrialEmail } from "./templates/trial.js";
import { renderWeeklyDigest } from "./templates/weekly-digest.js";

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
      return renderTrialEmail({ id, locale, appUrl: APP_URL, name, days: 3 });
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
