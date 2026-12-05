import net from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { SmtpEmailProvider, SmtpError, buildMime } from "./smtp-email-provider.ts";

// A tiny SMTP server on loopback. It records every client line and answers like a real one.
interface Fake {
  port: number;
  lines: string[];
  data: string[];
  close(): Promise<void>;
}
async function fakeServer(opts: {
  auth?: string;
  rejectRcpt?: boolean;
  greeting?: string;
  authFail?: boolean;
}): Promise<Fake> {
  const lines: string[] = [];
  const data: string[] = [];
  const sockets = new Set<net.Socket>();
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on("error", () => undefined);
    socket.write(`${opts.greeting ?? "220 fake ESMTP"}\r\n`);
    let buf = "";
    let inData = false;
    let body = "";
    let authStep = 0;
    socket.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      let i = buf.indexOf("\r\n");
      while (i !== -1) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 2);
        i = buf.indexOf("\r\n");
        if (inData) {
          if (line === ".") {
            inData = false;
            data.push(body);
            body = "";
            socket.write("250 queued\r\n");
          } else body += `${line}\r\n`;
          continue;
        }
        lines.push(authStep > 0 ? "<auth-credential>" : line);
        if (authStep === 1) {
          authStep = 2;
          socket.write("334 UGFzc3dvcmQ6\r\n");
        } else if (authStep === 2) {
          authStep = 0;
          socket.write("235 ok\r\n");
        } else if (line.startsWith("EHLO")) {
          socket.write(
            `250-fake\r\n${opts.auth ? `250-AUTH ${opts.auth}\r\n` : ""}250 8BITMIME\r\n`,
          );
        } else if (line.startsWith("AUTH PLAIN")) {
          socket.write(opts.authFail ? "535 5.7.8 authentication failed\r\n" : "235 ok\r\n");
        } else if (line === "AUTH LOGIN") {
          authStep = 1;
          socket.write("334 VXNlcm5hbWU6\r\n");
        } else if (line.startsWith("MAIL FROM")) socket.write("250 ok\r\n");
        else if (line.startsWith("RCPT TO")) {
          socket.write(opts.rejectRcpt ? "550 no such user\r\n" : "250 ok\r\n");
        } else if (line === "DATA") {
          inData = true;
          socket.write("354 go\r\n");
        } else if (line === "QUIT") socket.end("221 bye\r\n");
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as net.AddressInfo).port;
  return {
    port,
    lines,
    data,
    close: () =>
      new Promise<void>((resolve) => {
        for (const s of sockets) s.destroy();
        server.close(() => {
          resolve();
        });
      }),
  };
}

let fake: Fake | undefined;
afterEach(async () => {
  await fake?.close();
  fake = undefined;
});

const base = { host: "127.0.0.1", security: "none" as const, from: "noreply@example.com" };
const message = {
  to: "sara@example.net",
  subject: "Verify your email",
  html: "<p>Hi</p>",
  text: "Hi",
};

describe("SmtpEmailProvider", () => {
  it("sends a message through the SMTP steps and returns the message id", async () => {
    fake = await fakeServer({});
    const result = await new SmtpEmailProvider({ ...base, port: fake.port }).send(message);
    expect(result.id).toMatch(/^<[0-9a-f-]+@example\.com>$/);
    expect(fake.lines.slice(0, 4)).toEqual([
      "EHLO example.com",
      "MAIL FROM:<noreply@example.com>",
      "RCPT TO:<sara@example.net>",
      "DATA",
    ]);
    expect(fake.data).toHaveLength(1);
    expect(fake.data[0]).toContain("To: sara@example.net");
    expect(fake.data[0]).toContain("multipart/alternative");
  });

  it("encodes an Arabic subject and body so they survive the wire", async () => {
    fake = await fakeServer({});
    await new SmtpEmailProvider({ ...base, port: fake.port }).send({
      ...message,
      subject: "تأكيد بريدك",
      html: '<p dir="rtl">مرحبا</p>',
      text: "مرحبا",
    });
    const raw = fake.data[0] ?? "";
    expect(raw).toMatch(/Subject: =\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=/);
    expect(raw).not.toContain("مرحبا");
    const html =
      /text\/html; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([\s\S]*?)\r\n--/.exec(
        raw,
      )?.[1] ?? "";
    expect(Buffer.from(html.replace(/\r\n/g, ""), "base64").toString("utf8")).toContain("مرحبا");
  });

  it("authenticates with PLAIN or LOGIN and never writes the credentials into an error", async () => {
    fake = await fakeServer({ auth: "PLAIN LOGIN" });
    await new SmtpEmailProvider({
      ...base,
      port: fake.port,
      user: "apikey",
      password: "pw-123",
    }).send(message);
    expect(fake.lines.some((l) => l.startsWith("AUTH PLAIN"))).toBe(true);
    await fake.close();
    fake = await fakeServer({ auth: "LOGIN" });
    await new SmtpEmailProvider({
      ...base,
      port: fake.port,
      user: "apikey",
      password: "pw-123",
    }).send(message);
    expect(fake.lines).toContain("AUTH LOGIN");
    expect(fake.data).toHaveLength(1);
  });

  it("keeps the user name and password out of the error when the login is refused", async () => {
    fake = await fakeServer({ auth: "PLAIN", authFail: true });
    const error = await new SmtpEmailProvider({
      ...base,
      port: fake.port,
      user: "apikey-user",
      password: "pw-secret-987", // secret-scan:allow fake test fixture
    })
      .send(message)
      .catch((e: unknown) => e);
    expect((error as SmtpError).step).toBe("auth");
    expect((error as SmtpError).code).toBe(535);
    const text = JSON.stringify({ m: (error as Error).message, s: (error as Error).stack });
    expect(text).not.toContain("pw-secret-987");
    expect(text).not.toContain("apikey-user");
    expect(text).not.toContain(Buffer.from("\0apikey-user\0pw-secret-987").toString("base64"));
  });

  it("fails with the step and code when the server refuses the recipient", async () => {
    fake = await fakeServer({ rejectRcpt: true });
    const error = await new SmtpEmailProvider({ ...base, port: fake.port })
      .send(message)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SmtpError);
    expect((error as SmtpError).step).toBe("rcpt-to");
    expect((error as SmtpError).code).toBe(550);
    expect(fake.data).toHaveLength(0);
  });

  it("fails on a bad greeting and when credentials are set but the server offers no AUTH", async () => {
    fake = await fakeServer({ greeting: "554 go away" });
    await expect(
      new SmtpEmailProvider({ ...base, port: fake.port }).send(message),
    ).rejects.toMatchObject({ step: "greeting", code: 554 });
    await fake.close();
    fake = await fakeServer({});
    await expect(
      new SmtpEmailProvider({ ...base, port: fake.port, user: "u", password: "p" }).send(message),
    ).rejects.toMatchObject({ step: "auth" });
  });

  it("refuses plaintext to a non-loopback host and half-set credentials", () => {
    expect(() => new SmtpEmailProvider({ ...base, host: "smtp.example.com", port: 25 })).toThrow(
      /loopback/,
    );
    expect(() => new SmtpEmailProvider({ ...base, port: 25, user: "u" })).toThrow(/together/);
  });

  it("rejects line breaks, reserved headers and bad recipients, and sends html-only mail", async () => {
    const now = new Date("2026-12-05T00:00:00Z");
    const mime = (m: object): string =>
      buildMime("a@example.com", { ...message, ...m }, "<id@example.com>", now);
    expect(() => mime({ subject: "x\r\nBcc: evil@example.net" })).toThrow();
    expect(() => mime({ headers: { "X-Test": "a\nb" } })).toThrow();
    expect(() => mime({ headers: { Bcc: "evil@example.net" } })).toThrow(/reserved/);
    expect(() => mime({ to: "not an address" })).toThrow();
    expect(mime({ headers: { "List-Unsubscribe": "<mailto:u@example.com>" } })).toContain(
      "List-Unsubscribe:",
    );
    fake = await fakeServer({});
    await new SmtpEmailProvider({ ...base, port: fake.port }).send({
      ...message,
      text: undefined as unknown as string,
      html: ".\r\n.hidden\r\n",
    });
    expect(fake.data).toHaveLength(1);
  });
});
