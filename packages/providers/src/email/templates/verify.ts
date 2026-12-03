import { emailCopy } from "../catalog.js";
import { fill } from "../fill.js";
import { renderDocument } from "../layout.js";
import type { Locale, RenderedEmail } from "../types.js";
import { absoluteUrl } from "../urls.js";

export interface VerifyInput {
  locale: Locale;
  appUrl: string;
  name: string;
  actionPath: string;
  hours: number;
}

export function renderVerify(input: VerifyInput): RenderedEmail {
  const copy = emailCopy(input.locale);
  const url = absoluteUrl(input.appUrl, input.actionPath);
  const vars = { name: input.name, hours: String(input.hours) };
  const subject = fill(copy.verify.subject, vars);
  const doc = renderDocument({
    locale: input.locale,
    subject,
    preheader: fill(copy.verify.preheader, vars),
    paragraphs: [fill(copy.common.greeting, vars), fill(copy.verify.body, vars)],
    button: { label: fill(copy.verify.button, vars), url },
    linkFallback: copy.common.linkFallback,
    footnote: fill(copy.verify.footnote, vars),
    footerReason: copy.common.footer.reason,
    signoff: copy.common.signoff,
  });
  return { id: "verify", locale: input.locale, subject, ...doc };
}
