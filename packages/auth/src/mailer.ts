import {
  renderLockout,
  renderPasswordChanged,
  renderReset,
  renderSignupExisting,
  renderVerify,
  type EmailProvider,
  type RenderedEmail,
} from "@seo-geo/providers";
import type { Locale } from "./store.js";

export interface MailTarget {
  email: string;
  name: string;
  locale: Locale;
}

/** What auth needs to send. Failures are the caller's to catch: a mail problem must not change a response. */
export interface AuthMailer {
  sendVerify(to: MailTarget, token: string, ttlSeconds: number): Promise<void>;
  sendSignupExisting(to: MailTarget): Promise<void>;
  sendReset(to: MailTarget, token: string, ttlSeconds: number): Promise<void>;
  sendLockout(to: MailTarget, lockSeconds: number, at: Date): Promise<void>;
  sendPasswordChanged(to: MailTarget, at: Date): Promise<void>;
}

export function createProviderMailer(provider: EmailProvider, appUrl: string): AuthMailer {
  const send = async (to: string, mail: RenderedEmail): Promise<void> => {
    await provider.send({
      to,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      ...(mail.headers === undefined ? {} : { headers: mail.headers }),
    });
  };
  const day = (d: Date): string => d.toISOString().slice(0, 10);
  return {
    sendVerify: (to, token, ttl) =>
      send(
        to.email,
        renderVerify({
          locale: to.locale,
          appUrl,
          name: to.name,
          actionPath: `/verify/${token}`,
          hours: Math.round(ttl / 3600),
        }),
      ),
    sendSignupExisting: (to) =>
      send(to.email, renderSignupExisting({ locale: to.locale, appUrl, name: to.name })),
    sendReset: (to, token, ttl) =>
      send(
        to.email,
        renderReset({
          locale: to.locale,
          appUrl,
          name: to.name,
          actionPath: `/reset/${token}`,
          minutes: Math.round(ttl / 60),
        }),
      ),
    sendLockout: (to, lockSeconds, at) =>
      send(
        to.email,
        renderLockout({
          locale: to.locale,
          appUrl,
          name: to.name,
          date: day(at),
          // No location is known here. TO VERIFY: a geo lookup is not part of P0.
          approxLocation: "-",
          minutes: Math.max(1, Math.round(lockSeconds / 60)),
          actionPath: "/forgot",
        }),
      ),
    sendPasswordChanged: (to, at) =>
      send(
        to.email,
        renderPasswordChanged({ locale: to.locale, appUrl, name: to.name, date: day(at) }),
      ),
  };
}
