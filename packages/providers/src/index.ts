export type { EmailMessage, EmailProvider, SendResult } from "./email-provider.ts";
export { FileEmailProvider, type FileEmailProviderOptions } from "./file-email-provider.ts";
export {
  SmtpEmailProvider,
  SmtpError,
  buildMime,
  type SmtpEmailProviderOptions,
  type SmtpSecurity,
} from "./smtp-email-provider.ts";
export { assertEmailCatalogParity, emailCopy, LOCKOUT_FOOTNOTE } from "./email/catalog.ts";
export { writeEmailPreviews, sampleEmail, sampleEmails } from "./email/preview.ts";
export { renderEmailChanged } from "./email/templates/email-changed.ts";
export { renderInvite } from "./email/templates/invite.ts";
export { renderLockout } from "./email/templates/lockout.ts";
export { renderNewSignIn } from "./email/templates/new-signin.ts";
export { renderPasswordChanged } from "./email/templates/password-changed.ts";
export { renderReset } from "./email/templates/reset.ts";
export { renderSignupExisting } from "./email/templates/signup-existing.ts";
export { renderVerify } from "./email/templates/verify.ts";
export { renderTrialEmail } from "./email/templates/trial.ts";
export { renderWeeklyDigest } from "./email/templates/weekly-digest.ts";
export {
  renderWeeklyAiReport,
  type AiReportRecCode,
  type WeeklyAiReportInput,
} from "./email/templates/weekly-ai-report.ts";
export { EmailTemplateError, LOCALES, TEMPLATE_IDS } from "./email/types.ts";
export type { Locale, RenderedEmail, TemplateId } from "./email/types.ts";
export * from "./search-data/index.ts";
export * from "./answer-engine/index.ts";

export { buildGa4ReportRequest } from "./google-analytics/report-request.js";
export { decodeGa4Report } from "./google-analytics/report-response.js";
