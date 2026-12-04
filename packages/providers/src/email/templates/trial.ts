import { emailCopy } from "../catalog.ts";
import { boundedPlainText, fill } from "../fill.ts";
import { renderDocument } from "../layout.ts";
import { EmailTemplateError, type Locale, type RenderedEmail, type TemplateId } from "../types.ts";
import { absoluteUrl } from "../urls.ts";

export type TrialEmailId =
  "trial-welcome" | "trial-midpoint" | "trial-ending-soon" | "trial-ended" | "trial-winback";

export interface TrialEmailInput {
  id: TrialEmailId;
  locale: Locale;
  appUrl: string;
  name: string;
  /** Days remaining, as supplied by the caller. This template does not calculate a date. */
  days?: number;
  /** A real insight from the caller's data. Omitted when there is nothing to say. */
  insight?: string;
  /** Required for the marketing win-back. Transactional trial mail ignores it. */
  marketingOptIn?: boolean;
}

function pluralCategory(days: number, locale: Locale): string {
  const n = Math.abs(days);
  if (locale === "en") return n === 1 ? "one" : "other";
  if (n === 0) return "zero";
  if (n === 1) return "one";
  if (n === 2) return "two";
  const mod = n % 100;
  if (mod >= 3 && mod <= 10) return "few";
  if (mod >= 11 && mod <= 99) return "many";
  return "other";
}

function pluralSubject(template: string, days: number, locale: Locale): string {
  const forms = new Map<string, string>();
  for (const found of template.matchAll(/(\w+)\s*\{([^{}]*)\}/g)) {
    const name = found[1];
    const text = found[2];
    if (name !== undefined && text !== undefined) forms.set(name, text);
  }
  const chosen = forms.get(pluralCategory(days, locale)) ?? forms.get("other");
  if (chosen === undefined) throw new EmailTemplateError("trial plural subject is missing a form");
  const start = template.indexOf("{");
  const prefix = start < 0 ? "" : template.slice(0, start);
  return prefix + chosen.replaceAll("#", String(days));
}

export function renderTrialEmail(input: TrialEmailInput): RenderedEmail {
  if (input.id === "trial-winback" && input.marketingOptIn !== true) {
    throw new EmailTemplateError("trial win-back requires marketing opt-in");
  }
  if (input.id === "trial-ending-soon" && input.days === undefined) {
    throw new EmailTemplateError("trial ending soon requires days");
  }
  const copy = emailCopy(input.locale);
  const subject =
    input.id === "trial-ending-soon"
      ? pluralSubject(copy.trialEndingSoon.subject, input.days ?? 0, input.locale)
      : fill(subjectOf(copy, input.id), { name: input.name });
  const paragraphs = [fill(copy.common.greeting, { name: input.name }), subject];
  if (input.insight !== undefined) paragraphs.push(boundedPlainText(input.insight, 500));
  const unsubscribeUrl = absoluteUrl(input.appUrl, "/email/unsubscribe");
  const doc = renderDocument({
    locale: input.locale,
    subject,
    paragraphs,
    links: [{ url: absoluteUrl(input.appUrl, "/today") }],
    footerReason: copy.common.footer.reason,
    signoff: copy.common.signoff,
    ...(input.id === "trial-winback"
      ? { unsubscribe: { label: copy.common.footer.unsubscribe, url: unsubscribeUrl } }
      : {}),
  });
  return {
    id: input.id,
    locale: input.locale,
    subject,
    ...doc,
    ...(input.id === "trial-winback"
      ? {
          headers: {
            "List-Unsubscribe": `<${unsubscribeUrl}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
        }
      : {}),
  };
}

function subjectOf(
  copy: ReturnType<typeof emailCopy>,
  id: Exclude<TrialEmailId, "trial-ending-soon">,
): string {
  switch (id) {
    case "trial-welcome":
      return copy.trialWelcome.subject;
    case "trial-midpoint":
      return copy.trialMidpoint.subject;
    case "trial-ended":
      return copy.trialEnded.subject;
    case "trial-winback":
      return copy.trialWinback.subject;
  }
}

export function isTrialTemplate(id: TemplateId): id is TrialEmailId {
  return id.startsWith("trial-");
}
