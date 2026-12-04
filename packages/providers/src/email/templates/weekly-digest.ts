import { emailCopy } from "../catalog.ts";
import { fill } from "../fill.ts";
import { renderDocument, type StatLine } from "../layout.ts";
import { EmailTemplateError, type Locale, type RenderedEmail } from "../types.ts";
import { absoluteUrl } from "../urls.ts";

export interface WeeklyDigestInput {
  locale: Locale;
  appUrl: string;
  name: string;
  siteName: string;
  topChange: string;
  /** Display strings from the API. This template does not compute deltas. */
  stats: readonly StatLine[];
  nextAction: string;
  noDataReason?: string;
}

export function renderWeeklyDigest(input: WeeklyDigestInput): RenderedEmail {
  if (input.stats.length > 5) {
    throw new EmailTemplateError("digest accepts at most 5 stats");
  }
  const copy = emailCopy(input.locale);
  const vars = { name: input.name, siteName: input.siteName, reason: input.noDataReason ?? "" };
  const subject = fill(copy.digest.subject, vars);
  const paragraphs = [fill(copy.common.greeting, vars), copy.digest.glance];
  if (input.noDataReason !== undefined) {
    paragraphs.push(fill(copy.digest.noData, { reason: input.noDataReason }));
  } else if (input.stats.length === 0) {
    paragraphs.push(copy.digest.quiet);
  }
  paragraphs.push(copy.digest.nba, input.nextAction);
  const unsubscribeUrl = absoluteUrl(input.appUrl, "/email/unsubscribe");
  const manageUrl = absoluteUrl(input.appUrl, "/settings/notifications");
  const doc = renderDocument({
    locale: input.locale,
    subject,
    preheader: input.topChange,
    paragraphs,
    ...(input.noDataReason === undefined && input.stats.length > 0 ? { stats: input.stats } : {}),
    footerReason: copy.common.footer.reason,
    signoff: copy.common.signoff,
    manage: { label: copy.common.footer.manage, url: manageUrl },
    unsubscribe: { label: copy.common.footer.unsubscribe, url: unsubscribeUrl },
  });
  return {
    id: "weekly-digest",
    locale: input.locale,
    subject,
    ...doc,
    headers: {
      "List-Unsubscribe": `<${unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}
