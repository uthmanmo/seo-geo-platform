import type { Locale } from "./types.ts";

export interface StatLine {
  label: string;
  value: string;
  delta: string;
}

export interface EmailDocumentInput {
  locale: Locale;
  subject: string;
  preheader?: string;
  paragraphs: readonly string[];
  quote?: string;
  stats?: readonly StatLine[];
  button?: { label: string; url: string };
  links?: readonly { url: string }[];
  footnote?: string;
  footerReason: string;
  signoff: string;
  linkFallback?: string;
  unsubscribe?: { label: string; url: string };
  manage?: { label: string; url: string };
}

const INK = "#14181F";
const MUTED = "#4A5363";
const PAPER = "#FFFFFF";
const SURFACE = "#F3F6F7";
const LINE = "#DCE3E8";

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function paragraph(text: string): string {
  return `<p style="margin:0 0 16px;font-size:16px;line-height:1.7;color:${INK};">${escapeHtml(text)}</p>`;
}

/** Table layout with explicit colors so a client that inverts CSS still has a readable body. */
export function renderDocument(input: EmailDocumentInput): { html: string; text: string } {
  const dir = input.locale === "ar" ? "rtl" : "ltr";
  const lang = input.locale;
  const parts: string[] = [];
  if (input.preheader !== undefined) {
    parts.push(
      `<div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(input.preheader)}</div>`,
    );
  }
  for (const paragraphText of input.paragraphs) parts.push(paragraph(paragraphText));
  if (input.quote !== undefined) {
    parts.push(
      `<table role="presentation" dir="${dir}" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;"><tr><td style="padding:12px 16px;background:${SURFACE};border:1px solid ${LINE};color:${INK};font-size:16px;line-height:1.7;">${escapeHtml(input.quote)}</td></tr></table>`,
    );
  }
  if (input.stats !== undefined && input.stats.length > 0) {
    const rows = input.stats
      .map(
        (stat) =>
          `<tr><td style="padding:8px 0;color:${INK};font-size:16px;">${escapeHtml(stat.label)}</td><td style="padding:8px 0;color:${INK};font-size:16px;">${escapeHtml(stat.value)}</td><td style="padding:8px 0;color:${MUTED};font-size:16px;">${escapeHtml(stat.delta)}</td></tr>`,
      )
      .join("");
    parts.push(
      `<table role="presentation" dir="${dir}" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;">${rows}</table>`,
    );
  }
  if (input.button !== undefined) {
    parts.push(
      `<p style="margin:0 0 16px;"><a href="${escapeHtml(input.button.url)}" style="display:inline-block;background:${INK};color:${PAPER};text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:600;font-size:16px;line-height:1.4;">${escapeHtml(input.button.label)}</a></p>`,
    );
    if (input.linkFallback !== undefined) {
      parts.push(paragraph(input.linkFallback));
      parts.push(
        `<p style="margin:0 0 16px;font-size:14px;line-height:1.6;word-break:break-all;"><a href="${escapeHtml(input.button.url)}" style="color:${INK};">${escapeHtml(input.button.url)}</a></p>`,
      );
    }
  }
  for (const link of input.links ?? []) {
    parts.push(
      `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;word-break:break-all;"><a href="${escapeHtml(link.url)}" style="color:${INK};">${escapeHtml(link.url)}</a></p>`,
    );
  }
  if (input.footnote !== undefined) parts.push(paragraph(input.footnote));
  parts.push(
    `<p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:${MUTED};">${escapeHtml(input.footerReason)}</p>`,
  );
  parts.push(
    `<p style="margin:8px 0 0;font-size:13px;line-height:1.6;color:${MUTED};">${escapeHtml(input.signoff)}</p>`,
  );
  if (input.manage !== undefined) {
    parts.push(
      `<p style="margin:8px 0 0;font-size:13px;line-height:1.6;"><a href="${escapeHtml(input.manage.url)}" style="color:${INK};">${escapeHtml(input.manage.label)}</a></p>`,
    );
  }
  if (input.unsubscribe !== undefined) {
    parts.push(
      `<p style="margin:8px 0 0;font-size:13px;line-height:1.6;"><a href="${escapeHtml(input.unsubscribe.url)}" style="color:${INK};">${escapeHtml(input.unsubscribe.label)}</a></p>`,
    );
  }

  const html = `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${escapeHtml(input.subject)}</title>
</head>
<body bgcolor="${PAPER}" style="margin:0;padding:0;background:${PAPER};color:${INK};font-family:'IBM Plex Sans Arabic','Segoe UI',Tahoma,sans-serif;">
<table role="presentation" dir="${dir}" width="100%" cellpadding="0" cellspacing="0" bgcolor="${PAPER}" style="background:${PAPER};color:${INK};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" dir="${dir}" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td>${parts.join("")}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;

  const textLines: string[] = [input.subject, ""];
  if (input.preheader !== undefined) textLines.push(input.preheader, "");
  for (const paragraphText of input.paragraphs) textLines.push(paragraphText, "");
  if (input.quote !== undefined) textLines.push(`> ${input.quote}`, "");
  if (input.stats !== undefined) {
    for (const stat of input.stats) {
      textLines.push(`${stat.label}: ${stat.value} (${stat.delta})`);
    }
    textLines.push("");
  }
  if (input.button !== undefined) {
    textLines.push(input.button.label, input.button.url, "");
    if (input.linkFallback !== undefined) textLines.push(input.linkFallback, "");
  }
  for (const link of input.links ?? []) textLines.push(link.url);
  if ((input.links ?? []).length > 0) textLines.push("");
  if (input.footnote !== undefined) textLines.push(input.footnote, "");
  textLines.push(input.footerReason, input.signoff);
  if (input.manage !== undefined) textLines.push(input.manage.label, input.manage.url);
  if (input.unsubscribe !== undefined)
    textLines.push(input.unsubscribe.label, input.unsubscribe.url);

  return { html, text: textLines.join("\n") };
}
