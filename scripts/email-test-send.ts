// Sends ONE test email through the configured provider, to the address you pass. Run it by hand
// when a real SMTP service is ready (docs/runbooks/email-setup.md). It is never called by CI or
// by the app. Usage: pnpm email:test-send you@your-domain.example
import { loadEnv } from "../packages/core/src/env.ts";
import { SmtpEmailProvider } from "../packages/providers/src/smtp-email-provider.ts";

const to = process.argv[2];
if (to === undefined) {
  process.stderr.write("usage: pnpm email:test-send <your address>\n");
  process.exit(2);
}
const env = loadEnv();
if (env.EMAIL_PROVIDER !== "smtp") {
  process.stderr.write("EMAIL_PROVIDER is not smtp; nothing sent\n");
  process.exit(2);
}
const provider = new SmtpEmailProvider({
  host: env.EMAIL_SMTP_HOST ?? "",
  port: env.EMAIL_SMTP_PORT ?? 0,
  security: env.EMAIL_SMTP_SECURITY ?? "starttls",
  from: env.EMAIL_FROM,
  user: env.EMAIL_SMTP_USER,
  password: env.EMAIL_SMTP_PASSWORD,
});
try {
  const result = await provider.send({
    to,
    subject: "Rasad test email / رسالة تجريبية من رصد",
    html: '<p dir="rtl">رسالة تجريبية من رصد.</p><p dir="ltr">Test email from Rasad.</p>',
    text: "رسالة تجريبية من رصد.\nTest email from Rasad.",
  });
  process.stdout.write(`sent, message id ${result.id}\n`);
} catch (error) {
  process.stderr.write(`failed: ${error instanceof Error ? error.message : "unknown error"}\n`);
  process.exit(1);
}
