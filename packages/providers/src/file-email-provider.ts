import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import type { EmailMessage, EmailProvider } from "./email-provider.js";

const recipient = z.email();
const noLineBreaks = z.string().refine((v) => !/[\r\n]/.test(v), "must not contain line breaks");

const escapeHtml = (s: string): string =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export interface FileEmailProviderOptions {
  dir: string;
  from: string;
}

/** Development adapter: writes each email to <dir>/<timestamp>-<uuid>.html instead of sending. */
export class FileEmailProvider implements EmailProvider {
  constructor(private readonly options: FileEmailProviderOptions) {}

  async send(message: EmailMessage): Promise<{ id: string; path: string }> {
    const to = recipient.parse(message.to);
    const subject = noLineBreaks.parse(message.subject);
    const from = noLineBreaks.parse(this.options.from);
    const id = `${String(Date.now())}-${randomUUID()}`;
    const path = join(this.options.dir, `${id}.html`);
    const doc = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head>
<body>
<table border="0" cellpadding="4" style="font-family:sans-serif;font-size:13px;border-bottom:1px solid #ccc">
<tr><td><b>From</b></td><td>${escapeHtml(from)}</td></tr>
<tr><td><b>To</b></td><td>${escapeHtml(to)}</td></tr>
<tr><td><b>Subject</b></td><td>${escapeHtml(subject)}</td></tr>
</table>
${message.html}
</body>
</html>
`;
    await mkdir(this.options.dir, { recursive: true });
    await writeFile(path, doc, { encoding: "utf8", flag: "wx" });
    return { id, path };
  }
}
