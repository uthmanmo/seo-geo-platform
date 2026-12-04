import { emailCopy } from "../catalog.ts";
import { fill } from "../fill.ts";
import { renderDocument } from "../layout.ts";
import type { Locale, RenderedEmail } from "../types.ts";
import { absoluteUrl } from "../urls.ts";

export interface NewSignInInput {
  locale: Locale;
  appUrl: string;
  name: string;
  device: string;
  approxLocation: string;
  time: string;
  actionPath: string;
}

export function renderNewSignIn(input: NewSignInInput): RenderedEmail {
  const copy = emailCopy(input.locale);
  const url = absoluteUrl(input.appUrl, input.actionPath);
  const vars = {
    name: input.name,
    device: input.device,
    approxLocation: input.approxLocation,
    time: input.time,
  };
  const subject = fill(copy.newSignIn.subject, vars);
  const doc = renderDocument({
    locale: input.locale,
    subject,
    paragraphs: [fill(copy.common.greeting, vars), fill(copy.newSignIn.body, vars)],
    button: { label: copy.lockout.button, url },
    linkFallback: copy.common.linkFallback,
    footerReason: copy.common.footer.reason,
    signoff: copy.common.signoff,
  });
  return { id: "new-signin", locale: input.locale, subject, ...doc };
}
