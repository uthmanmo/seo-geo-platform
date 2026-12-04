import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import type { EmailMessage, EmailProvider, SendResult } from "./email-provider.ts";

const recipient = z.email();
const noLineBreaks = z.string().refine((v) => !/[\r\n]/.test(v), "must not contain line breaks");
const headerName = z.string().regex(/^[A-Za-z0-9-]+$/, "invalid header name");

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

function headerTable(
  from: string,
  to: string,
  subject: string,
  headers: Readonly<Record<string, string>>,
): string {
  const extra = Object.entries(headers)
    .map(
      ([name, value]) =>
        `<tr><td><b>${escapeHtml(name)}</b></td><td>${escapeHtml(value)}</td></tr>`,
    )
    .join("");
  return `<table border="0" cellpadding="4" style="font-family:sans-serif;font-size:13px;border-bottom:1px solid #ccc">
<tr><td><b>From</b></td><td>${escapeHtml(from)}</td></tr>
<tr><td><b>To</b></td><td>${escapeHtml(to)}</td></tr>
<tr><td><b>Subject</b></td><td>${escapeHtml(subject)}</td></tr>
${extra}</table>
`;
}

function isFullDocument(html: string): boolean {
  return /^\s*<!doctype html>/i.test(html) || /^\s*<html[\s>]/i.test(html);
}

/** Development adapter: writes each email to <dir>/<timestamp>-<uuid>.html instead of sending. */
export class FileEmailProvider implements EmailProvider {
  constructor(private readonly options: FileEmailProviderOptions) {}

  async send(message: EmailMessage): Promise<SendResult & { path: string }> {
    const to = recipient.parse(message.to);
    const subject = noLineBreaks.parse(message.subject);
    const from = noLineBreaks.parse(this.options.from);
    const headers: Record<string, string> = {};
    for (const [name, value] of Object.entries(message.headers ?? {})) {
      headers[headerName.parse(name)] = noLineBreaks.parse(value);
    }
    if (message.text?.includes("\r")) {
      throw new Error("text must not contain CR");
    }

    const id = `${String(Date.now())}-${randomUUID()}`;
    const path = join(this.options.dir, `${id}.html`);
    const banner = headerTable(from, to, subject, headers);
    const doc = isFullDocument(message.html)
      ? injectBanner(message.html, banner)
      : `<!doctype html>
<html>
<head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head>
<body>
${banner}
${message.html}
</body>
</html>
`;
    await mkdir(this.options.dir, { recursive: true });
    await writeFile(path, doc, { encoding: "utf8", flag: "wx" });

    let textPath: string | undefined;
    if (message.text !== undefined) {
      textPath = join(this.options.dir, `${id}.txt`);
      const textDoc = `From: ${from}\nTo: ${to}\nSubject: ${subject}\n\n${message.text}`;
      await writeFile(textPath, textDoc, { encoding: "utf8", flag: "wx" });
    }

    return textPath === undefined ? { id, path } : { id, path, textPath };
  }
}

function injectBanner(html: string, banner: string): string {
  const match = /<body[^>]*>/i.exec(html);
  if (!match) {
    return `${banner}${html}`;
  }
  const at = match.index + match[0].length;
  return `${html.slice(0, at)}${banner}${html.slice(at)}`;
}
