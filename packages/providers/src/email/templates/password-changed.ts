import { emailCopy } from "../catalog.js";
import { fill } from "../fill.js";
import { renderDocument } from "../layout.js";
import type { Locale, RenderedEmail } from "../types.js";
import { absoluteUrl } from "../urls.js";

export interface PasswordChangedInput {
  locale: Locale;
  appUrl: string;
  name: string;
  date: string;
}

export function renderPasswordChanged(input: PasswordChangedInput): RenderedEmail {
  const copy = emailCopy(input.locale);
  const vars = { name: input.name, date: input.date };
  const subject = fill(copy.passwordChanged.subject, vars);
  const doc = renderDocument({
    locale: input.locale,
    subject,
    paragraphs: [fill(copy.common.greeting, vars), fill(copy.passwordChanged.body, vars)],
    links: [{ url: absoluteUrl(input.appUrl, "/login") }],
    footerReason: copy.common.footer.reason,
    signoff: copy.common.signoff,
  });
  return { id: "password-changed", locale: input.locale, subject, ...doc };
}
