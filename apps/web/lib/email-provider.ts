import { realpathSync } from "node:fs";
import { dirname } from "node:path";
import type { Env } from "@seo-geo/core";
import { FileEmailProvider, SmtpEmailProvider, type EmailProvider } from "@seo-geo/providers";

/**
 * The one place that turns the environment into an email provider. `smtp` sends real mail (the env
 * schema has already required the host, port and security, and refuses to boot in production
 * without it); `file` writes previews to tmp/mail and is for development and tests only.
 */
export function createEmailProvider(env: Env): EmailProvider {
  if (env.EMAIL_PROVIDER === "smtp") {
    return new SmtpEmailProvider({
      host: env.EMAIL_SMTP_HOST ?? "",
      port: env.EMAIL_SMTP_PORT ?? 0,
      security: env.EMAIL_SMTP_SECURITY ?? "starttls",
      from: env.EMAIL_FROM,
      user: env.EMAIL_SMTP_USER,
      password: env.EMAIL_SMTP_PASSWORD,
    });
  }
  const testDir = env.NODE_ENV === "test" ? process.env.RASAD_TEST_MAIL_DIR : undefined;
  if (testDir !== undefined) {
    const parent = dirname(testDir);
    if (
      !/^\/tmp\/rasad-scratch\/(?:seed-screenshots|e2e-audit-proof|e2e-http|e2e-browser)-[a-zA-Z0-9]+\/mail$/.test(
        testDir,
      ) ||
      realpathSync(parent) !== parent
    ) {
      throw new Error("Invalid Rasad test mail directory");
    }
  }
  return new FileEmailProvider({ dir: testDir ?? "tmp/mail", from: env.EMAIL_FROM });
}
