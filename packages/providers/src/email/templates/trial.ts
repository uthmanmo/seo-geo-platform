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
  /** A real insight from the caller's data. Omitted when there is nothing to say. */
  insight?: string;
  /** Required for the marketing win-back. Transactional trial mail ignores it. */
  marketingOptIn?: boolean;
}

export function renderTrialEmail(input: TrialEmailInput): RenderedEmail {
  if (input.id === "trial-winback" && input.marketingOptIn !== true) {
    throw new EmailTemplateError("trial win-back requires marketing opt-in");
  }
  const copy = emailCopy(input.locale);
  const subject = fill(subjectOf(copy, input.id), { name: input.name });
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

function subjectOf(copy: ReturnType<typeof emailCopy>, id: TrialEmailId): string {
  switch (id) {
    case "trial-welcome":
      return copy.trialWelcome.subject;
    case "trial-midpoint":
      return copy.trialMidpoint.subject;
    case "trial-ending-soon":
      return copy.trialEndingSoon.subject;
    case "trial-ended":
      return copy.trialEnded.subject;
    case "trial-winback":
      return copy.trialWinback.subject;
  }
}

export function isTrialTemplate(id: TemplateId): id is TrialEmailId {
  return id.startsWith("trial-");
}
