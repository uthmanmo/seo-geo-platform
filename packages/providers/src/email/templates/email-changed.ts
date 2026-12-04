import { emailCopy } from "../catalog.ts";
import { fill } from "../fill.ts";
import { renderDocument } from "../layout.ts";
import type { Locale, RenderedEmail } from "../types.ts";
import { absoluteUrl } from "../urls.ts";

export interface EmailChangedInput {
  locale: Locale;
  appUrl: string;
  name: string;
  newEmail: string;
}

export function renderEmailChanged(input: EmailChangedInput): RenderedEmail {
  const copy = emailCopy(input.locale);
  const vars = { name: input.name, newEmail: input.newEmail };
  const subject = fill(copy.emailChanged.subject, vars);
  const doc = renderDocument({
    locale: input.locale,
    subject,
    paragraphs: [fill(copy.common.greeting, vars), fill(copy.emailChanged.body, vars)],
    links: [{ url: absoluteUrl(input.appUrl, "/login") }],
    footerReason: copy.common.footer.reason,
    signoff: copy.common.signoff,
  });
  return { id: "email-changed", locale: input.locale, subject, ...doc };
}
