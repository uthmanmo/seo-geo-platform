import { emailCopy, LOCKOUT_FOOTNOTE } from "../catalog.ts";
import { fill } from "../fill.ts";
import { renderDocument } from "../layout.ts";
import type { Locale, RenderedEmail } from "../types.ts";
import { absoluteUrl } from "../urls.ts";

export interface LockoutInput {
  locale: Locale;
  appUrl: string;
  name: string;
  date: string;
  approxLocation: string;
  minutes: number;
  actionPath: string;
}

export function renderLockout(input: LockoutInput): RenderedEmail {
  const copy = emailCopy(input.locale);
  const url = absoluteUrl(input.appUrl, input.actionPath);
  const vars = {
    name: input.name,
    date: input.date,
    approxLocation: input.approxLocation,
    minutes: String(input.minutes),
  };
  const subject = fill(copy.lockout.subject, vars);
  const doc = renderDocument({
    locale: input.locale,
    subject,
    paragraphs: [fill(copy.common.greeting, vars), fill(copy.lockout.body, vars)],
    button: { label: fill(copy.lockout.button, vars), url },
    linkFallback: copy.common.linkFallback,
    footnote: LOCKOUT_FOOTNOTE[input.locale],
    footerReason: copy.common.footer.reason,
    signoff: copy.common.signoff,
  });
  return { id: "lockout", locale: input.locale, subject, ...doc };
}
