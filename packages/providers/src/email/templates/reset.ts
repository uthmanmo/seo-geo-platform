import { emailCopy } from "../catalog.ts";
import { fill } from "../fill.ts";
import { renderDocument } from "../layout.ts";
import type { Locale, RenderedEmail } from "../types.ts";
import { absoluteUrl } from "../urls.ts";

export interface ResetInput {
  locale: Locale;
  appUrl: string;
  name: string;
  actionPath: string;
  minutes: number;
}

export function renderReset(input: ResetInput): RenderedEmail {
  const copy = emailCopy(input.locale);
  const url = absoluteUrl(input.appUrl, input.actionPath);
  const vars = { name: input.name, minutes: String(input.minutes) };
  const subject = fill(copy.reset.subject, vars);
  const doc = renderDocument({
    locale: input.locale,
    subject,
    paragraphs: [fill(copy.common.greeting, vars), fill(copy.reset.body, vars)],
    button: { label: fill(copy.reset.button, vars), url },
    linkFallback: copy.common.linkFallback,
    footnote: fill(copy.reset.footnote, vars),
    footerReason: copy.common.footer.reason,
    signoff: copy.common.signoff,
  });
  return { id: "reset", locale: input.locale, subject, ...doc };
}
