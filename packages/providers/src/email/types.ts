export const LOCALES = ["ar", "en"] as const;
export type Locale = (typeof LOCALES)[number];

export const TEMPLATE_IDS = [
  "verify",
  "reset",
  "invite",
  "signup-existing",
  "lockout",
  "new-signin",
  "password-changed",
  "email-changed",
  "weekly-digest",
  "trial-welcome",
  "trial-midpoint",
  "trial-ending-soon",
  "trial-ended",
  "trial-winback",
  "weekly-ai-report",
] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];

export interface RenderedEmail {
  id: TemplateId;
  locale: Locale;
  subject: string;
  /** Full HTML document. */
  html: string;
  text: string;
  headers?: Readonly<Record<string, string>>;
}

export class EmailTemplateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmailTemplateError";
  }
}
