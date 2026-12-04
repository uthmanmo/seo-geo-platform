import { emailCopy } from "../catalog.ts";
import { boundedPlainText, fill } from "../fill.ts";
import { renderDocument } from "../layout.ts";
import type { Locale, RenderedEmail } from "../types.ts";
import { absoluteUrl } from "../urls.ts";

export const INVITE_MESSAGE_MAX = 500;

export interface InviteInput {
  locale: Locale;
  appUrl: string;
  name: string;
  inviter: string;
  inviterEmail: string;
  workspace: string;
  role: string;
  date: string;
  actionPath: string;
  message?: string;
}

export function renderInvite(input: InviteInput): RenderedEmail {
  const copy = emailCopy(input.locale);
  const url = absoluteUrl(input.appUrl, input.actionPath);
  const vars = {
    name: input.name,
    inviter: input.inviter,
    inviterEmail: input.inviterEmail,
    workspace: input.workspace,
    role: input.role,
    date: input.date,
  };
  const subject = fill(copy.invite.subject, vars);
  const quote =
    input.message === undefined ? undefined : boundedPlainText(input.message, INVITE_MESSAGE_MAX);
  const doc = renderDocument({
    locale: input.locale,
    subject,
    paragraphs: [fill(copy.common.greeting, vars), fill(copy.invite.body, vars)],
    ...(quote === undefined || quote.length === 0 ? {} : { quote }),
    button: { label: fill(copy.invite.button, vars), url },
    linkFallback: copy.common.linkFallback,
    footnote: fill(copy.invite.footnote, vars),
    footerReason: copy.common.footer.reason,
    signoff: copy.common.signoff,
  });
  return { id: "invite", locale: input.locale, subject, ...doc };
}
