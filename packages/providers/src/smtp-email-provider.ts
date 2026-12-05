import { randomBytes, randomUUID } from "node:crypto";
import net from "node:net";
import tls from "node:tls";
import { z } from "zod";
import type { EmailMessage, EmailProvider, SendResult } from "./email-provider.ts";

// Production email through any SMTP service (SMTP is the one protocol every provider speaks, so no
// vendor API and no new dependency). Security rules:
//   - "tls" is implicit TLS (usually port 465), "starttls" upgrades first (usually 587). Both check
//     the server certificate with Node's defaults; there is no option to switch that off.
//   - "none" is plaintext and is accepted ONLY for a loopback host (tests, local relay).
//   - Credentials are sent only on an encrypted connection (or loopback).
//   - Header names and values may not contain line breaks, and the reserved headers cannot be set.
//   - Errors name the SMTP step and reply code, never the user name or password.
// UNVERIFIED against a real provider: the first real send is the proof (see docs/runbooks/email-setup.md).

export type SmtpSecurity = "tls" | "starttls" | "none";

export interface SmtpEmailProviderOptions {
  host: string;
  port: number;
  security: SmtpSecurity;
  /** Envelope and header From address (plain address, no display name). */
  from: string;
  user?: string | undefined;
  password?: string | undefined;
  /** Name sent in EHLO. Defaults to the domain of `from`. */
  helloName?: string | undefined;
  timeoutMs?: number | undefined;
}

export class SmtpError extends Error {
  readonly step: string;
  readonly code: number | undefined;
  constructor(step: string, code?: number, detail?: string) {
    super(
      `smtp ${step} failed${code === undefined ? "" : ` (${String(code)})`}${detail ? `: ${detail}` : ""}`,
    );
    this.name = "SmtpError";
    this.step = step;
    this.code = code;
  }
}

const recipient = z.email();
const address = z.email();
const noLineBreaks = z.string().refine((v) => !/[\r\n]/.test(v), "must not contain line breaks");
const headerName = z.string().regex(/^[A-Za-z0-9-]+$/, "invalid header name");
const RESERVED = new Set([
  "from",
  "to",
  "cc",
  "bcc",
  "subject",
  "date",
  "message-id",
  "mime-version",
  "content-type",
  "content-transfer-encoding",
]);

const isLoopback = (host: string): boolean =>
  host === "localhost" || host === "::1" || /^127\.\d+\.\d+\.\d+$/.test(host);

const b64 = (s: string): string => Buffer.from(s, "utf8").toString("base64");
const wrap76 = (s: string): string => s.replace(/(.{76})/g, "$1\r\n");
const crlf = (s: string): string => s.replace(/\r?\n/g, "\r\n");
const encodedWord = (s: string): string => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);

/** Builds the RFC 5322 message. Exported for tests. */
export function buildMime(
  from: string,
  message: EmailMessage,
  messageId: string,
  date: Date,
): string {
  const to = recipient.parse(message.to);
  const subject = noLineBreaks.parse(message.subject);
  const extra: string[] = [];
  for (const [name, value] of Object.entries(message.headers ?? {})) {
    const n = headerName.parse(name);
    if (RESERVED.has(n.toLowerCase())) throw new Error(`header ${n} is reserved`);
    extra.push(`${n}: ${noLineBreaks.parse(value)}`);
  }
  const head = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${encodedWord(subject)}`,
    `Date: ${date.toUTCString().replace("GMT", "+0000")}`,
    `Message-ID: ${messageId}`,
    "MIME-Version: 1.0",
    ...extra,
  ];
  const part = (type: string, body: string): string =>
    `Content-Type: ${type}; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap76(b64(crlf(body)))}\r\n`;
  if (message.text === undefined) {
    return `${head.join("\r\n")}\r\n${part("text/html", message.html)}`;
  }
  const boundary = `=_${randomBytes(12).toString("hex")}`;
  return (
    `${head.join("\r\n")}\r\nContent-Type: multipart/alternative; boundary="${boundary}"\r\n\r\n` +
    `--${boundary}\r\n${part("text/plain", message.text)}` +
    `--${boundary}\r\n${part("text/html", message.html)}` +
    `--${boundary}--\r\n`
  );
}

interface Reply {
  code: number;
  lines: string[];
}

class Conn {
  private buf = "";
  private queue: string[] = [];
  private waiter: (() => void) | undefined;
  private failure: Error | undefined;
  constructor(
    readonly socket: net.Socket,
    timeoutMs: number,
  ) {
    socket.setEncoding("utf8");
    socket.on("data", this.onData);
    socket.on("error", this.onError);
    socket.on("close", () => {
      this.onError(new SmtpError("connection", undefined, "closed"));
    });
    socket.setTimeout(timeoutMs, () => {
      this.onError(new SmtpError("timeout"));
    });
  }
  private onData = (chunk: string): void => {
    this.buf += chunk;
    let i = this.buf.indexOf("\r\n");
    while (i !== -1) {
      this.queue.push(this.buf.slice(0, i));
      this.buf = this.buf.slice(i + 2);
      i = this.buf.indexOf("\r\n");
    }
    this.waiter?.();
  };
  private onError = (e: Error): void => {
    this.failure ??= e;
    this.waiter?.();
  };
  detach(): void {
    this.socket.removeListener("data", this.onData);
    this.socket.setTimeout(0);
  }
  private async line(): Promise<string> {
    for (;;) {
      const l = this.queue.shift();
      if (l !== undefined) return l;
      if (this.failure) throw this.failure;
      await new Promise<void>((resolve) => {
        this.waiter = resolve;
      });
      this.waiter = undefined;
    }
  }
  async reply(step: string): Promise<Reply> {
    const lines: string[] = [];
    for (;;) {
      const l = await this.line();
      const m = /^(\d{3})([ -])(.*)$/.exec(l);
      if (!m) throw new SmtpError(step, undefined, "unreadable reply");
      lines.push(m[3] ?? "");
      if (m[2] === " ") return { code: Number(m[1]), lines };
    }
  }
  write(s: string): void {
    this.socket.write(s);
  }
}

export class SmtpEmailProvider implements EmailProvider {
  constructor(private readonly options: SmtpEmailProviderOptions) {
    address.parse(options.from);
    if (options.security === "none" && !isLoopback(options.host)) {
      throw new Error("plaintext SMTP is only allowed for a loopback host");
    }
    if ((options.user === undefined) !== (options.password === undefined)) {
      throw new Error("SMTP user and password must be set together");
    }
  }

  async send(message: EmailMessage): Promise<SendResult> {
    const o = this.options;
    const timeoutMs = o.timeoutMs ?? 15_000;
    const domain = o.from.split("@")[1] ?? "localhost";
    const messageId = `<${randomUUID()}@${domain}>`;
    const data = buildMime(o.from, message, messageId, new Date());
    const to = recipient.parse(message.to);

    const raw =
      o.security === "tls"
        ? tls.connect({ host: o.host, port: o.port, servername: o.host })
        : net.connect({ host: o.host, port: o.port });
    let conn = new Conn(raw, timeoutMs);
    const expect = async (step: string, ok: (c: number) => boolean): Promise<Reply> => {
      const r = await conn.reply(step);
      if (!ok(r.code)) throw new SmtpError(step, r.code);
      return r;
    };
    const cmd = async (step: string, line: string, ok: (c: number) => boolean): Promise<Reply> => {
      conn.write(`${line}\r\n`);
      return expect(step, ok);
    };
    const is2 = (c: number): boolean => c >= 200 && c < 300;
    try {
      await expect("greeting", (c) => c === 220);
      const hello = o.helloName ?? domain;
      let caps = await cmd("ehlo", `EHLO ${hello}`, is2);
      if (o.security === "starttls") {
        if (!caps.lines.some((l) => /^STARTTLS$/i.test(l))) {
          throw new SmtpError("starttls", undefined, "server does not offer it");
        }
        await cmd("starttls", "STARTTLS", (c) => c === 220);
        conn.detach();
        const upgraded = tls.connect({ socket: raw, servername: o.host });
        conn = new Conn(upgraded, timeoutMs);
        caps = await cmd("ehlo", `EHLO ${hello}`, is2);
      }
      if (o.user !== undefined && o.password !== undefined) {
        const advertised = caps.lines.find((l) => /^AUTH\s/i.test(l)) ?? "";
        if (/\bPLAIN\b/i.test(advertised)) {
          await cmd("auth", `AUTH PLAIN ${b64(`\0${o.user}\0${o.password}`)}`, is2);
        } else if (/\bLOGIN\b/i.test(advertised)) {
          await cmd("auth", "AUTH LOGIN", (c) => c === 334);
          await cmd("auth", b64(o.user), (c) => c === 334);
          await cmd("auth", b64(o.password), is2);
        } else {
          throw new SmtpError("auth", undefined, "server offers no PLAIN or LOGIN");
        }
      }
      await cmd("mail-from", `MAIL FROM:<${o.from}>`, is2);
      await cmd("rcpt-to", `RCPT TO:<${to}>`, is2);
      await cmd("data", "DATA", (c) => c === 354);
      const stuffed = data.replace(/(^|\r\n)\./g, "$1..");
      conn.write(`${stuffed}${stuffed.endsWith("\r\n") ? "" : "\r\n"}.\r\n`);
      await expect("data-end", is2);
      conn.write("QUIT\r\n");
      return { id: messageId };
    } finally {
      conn.socket.destroy();
    }
  }
}
