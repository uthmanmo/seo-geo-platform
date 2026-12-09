// Weekly AI visibility report email. INERT: this only renders text. Nothing here sends mail, reads the
// database or calls an engine; the caller passes display strings. Recommendation codes come from the
// GEO recommendations engine (packages/core geo-recommendations) and map to approved catalog copy.
// No engine name appears in the copy.
import { emailCopy, type EmailCatalog } from "../catalog.ts";
import { boundedPlainText, fill } from "../fill.ts";
import { renderDocument, type StatLine } from "../layout.ts";
import { EmailTemplateError, type Locale, type RenderedEmail } from "../types.ts";
import { absoluteUrl } from "../urls.ts";

export type AiReportRecCode = keyof EmailCatalog["aiReport"]["recs"];

export interface AiReportRecommendation {
  code: AiReportRecCode;
  /** The tracked question, as the user wrote it. Collapsed and bounded before it is shown. */
  promptText: string;
}

export interface WeeklyAiReportInput {
  locale: Locale;
  appUrl: string;
  name: string;
  workspaceName: string;
  /** Display strings from the API. This template does not compute numbers. */
  stats: readonly StatLine[];
  recommendations: readonly AiReportRecommendation[];
  noDataReason?: string;
}

export const MAX_AI_REPORT_STATS = 5;
export const MAX_AI_REPORT_RECS = 3;

export function renderWeeklyAiReport(input: WeeklyAiReportInput): RenderedEmail {
  if (input.stats.length > MAX_AI_REPORT_STATS) {
    throw new EmailTemplateError("ai report accepts at most 5 stats");
  }
  if (input.recommendations.length > MAX_AI_REPORT_RECS) {
    throw new EmailTemplateError("ai report accepts at most 3 recommendations");
  }
  const copy = emailCopy(input.locale);
  const vars = { name: input.name, workspaceName: input.workspaceName };
  const subject = fill(copy.aiReport.subject, vars);
  const paragraphs = [fill(copy.common.greeting, vars), copy.digest.glance];
  if (input.noDataReason !== undefined) {
    paragraphs.push(fill(copy.aiReport.noData, { reason: input.noDataReason }));
  } else if (input.stats.length === 0) {
    paragraphs.push(copy.aiReport.quiet);
  }
  if (input.noDataReason === undefined && input.recommendations.length > 0) {
    paragraphs.push(copy.aiReport.recsTitle);
    for (const rec of input.recommendations) {
      const copyForCode = copy.aiReport.recs[rec.code];
      paragraphs.push(`${boundedPlainText(rec.promptText, 200)}: ${copyForCode}`);
    }
  }
  const unsubscribeUrl = absoluteUrl(input.appUrl, "/email/unsubscribe");
  const manageUrl = absoluteUrl(input.appUrl, "/settings/notifications");
  const doc = renderDocument({
    locale: input.locale,
    subject,
    preheader: copy.digest.glance,
    paragraphs,
    ...(input.noDataReason === undefined && input.stats.length > 0 ? { stats: input.stats } : {}),
    footerReason: copy.common.footer.reason,
    signoff: copy.common.signoff,
    manage: { label: copy.common.footer.manage, url: manageUrl },
    unsubscribe: { label: copy.common.footer.unsubscribe, url: unsubscribeUrl },
  });
  return {
    id: "weekly-ai-report",
    locale: input.locale,
    subject,
    ...doc,
    headers: {
      "List-Unsubscribe": `<${unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}
