import { renderInvite, type EmailProvider } from "@seo-geo/providers";

export interface InviteMail {
  to: string;
  locale: "ar" | "en";
  token: string;
  workspaceName: string;
  role: string;
  inviterName: string;
  inviterEmail: string;
  date: Date;
  message?: string;
}

/** A mail failure never undoes an invite: the caller reports "not sent" and the admin can resend. */
export interface InviteMailer {
  sendInvite(mail: InviteMail): Promise<void>;
}

export function createProviderInviteMailer(provider: EmailProvider, appUrl: string): InviteMailer {
  return {
    sendInvite: async (m) => {
      const rendered = renderInvite({
        locale: m.locale,
        appUrl,
        name: m.to,
        inviter: m.inviterName,
        inviterEmail: m.inviterEmail,
        workspace: m.workspaceName,
        role: m.role,
        date: m.date.toISOString().slice(0, 10),
        actionPath: `/invite/${m.token}`,
        ...(m.message === undefined ? {} : { message: m.message }),
      });
      await provider.send({
        to: m.to,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        ...(rendered.headers === undefined ? {} : { headers: rendered.headers }),
      });
    },
  };
}
