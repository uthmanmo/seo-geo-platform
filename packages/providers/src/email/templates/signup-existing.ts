import { emailCopy } from "../catalog.js";
import { fill } from "../fill.js";
import { renderDocument } from "../layout.js";
import type { Locale, RenderedEmail } from "../types.js";
import { absoluteUrl } from "../urls.js";

export interface SignupExistingInput {
  locale: Locale;
  appUrl: string;
  name: string;
}

export function renderSignupExisting(input: SignupExistingInput): RenderedEmail {
  const copy = emailCopy(input.locale);
  const vars = { name: input.name };
  const subject = fill(copy.signupExisting.subject, vars);
  const doc = renderDocument({
    locale: input.locale,
    subject,
    paragraphs: [fill(copy.common.greeting, vars), fill(copy.signupExisting.body, vars)],
    links: [
      { url: absoluteUrl(input.appUrl, "/login") },
      { url: absoluteUrl(input.appUrl, "/forgot") },
    ],
    footerReason: copy.common.footer.reason,
    signoff: copy.common.signoff,
  });
  return { id: "signup-existing", locale: input.locale, subject, ...doc };
}
