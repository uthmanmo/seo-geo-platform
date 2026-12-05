import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import tls from "node:tls";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { SmtpEmailProvider, SmtpError } from "./smtp-email-provider.ts";

// TLS and AUTH over TLS against an in-process server. The certificates are made at test time with
// the openssl command in a temp folder that is removed afterwards. Nothing is written to the repo.

interface Pair {
  cert: string;
  key: string;
}
function makeCert(san: string): Pair {
  const dir = mkdtempSync(join(tmpdir(), "smtp-tls-"));
  try {
    execFileSync(
      "openssl",
      [
        "req",
        "-x509",
        "-newkey",
        "ec",
        "-pkeyopt",
        "ec_paramgen_curve:prime256v1",
        "-nodes",
        "-keyout",
        join(dir, "k.pem"),
        "-out",
        join(dir, "c.pem"),
        "-days",
        "1",
        "-subj",
        "/CN=smtp-test",
        "-addext",
        `subjectAltName=${san}`,
      ],
      { stdio: "ignore" },
    );
    return {
      cert: readFileSync(join(dir, "c.pem"), "utf8"),
      key: readFileSync(join(dir, "k.pem"), "utf8"),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

interface Seen {
  lines: string[];
  authBeforeTls: boolean;
  authAfterTls: boolean;
  delivered: number;
}

type Mode = "implicit" | "starttls" | "starttls-not-offered";

function attach(socket: net.Socket, seen: Seen, mode: Mode, pair: Pair, encrypted: boolean): void {
  socket.on("error", () => undefined);
  let buf = "";
  let inData = false;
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
          seen.delivered += 1;
          socket.write("250 queued\r\n");
        }
        continue;
      }
      seen.lines.push(line.startsWith("AUTH") ? "AUTH <redacted>" : line);
      if (line.startsWith("EHLO")) {
        const caps = [`250-fake`];
        if (mode === "starttls" && !encrypted) caps.push("250-STARTTLS");
        if (encrypted || mode === "starttls-not-offered") caps.push("250-AUTH PLAIN");
        caps.push("250 8BITMIME");
        socket.write(`${caps.join("\r\n")}\r\n`);
      } else if (line === "STARTTLS") {
        socket.write("220 ready\r\n");
        socket.removeAllListeners("data");
        const secure = new tls.TLSSocket(socket, {
          isServer: true,
          secureContext: tls.createSecureContext({ cert: pair.cert, key: pair.key }),
        });
        attach(secure, seen, mode, pair, true);
        return;
      } else if (line.startsWith("AUTH PLAIN")) {
        if (encrypted) seen.authAfterTls = true;
        else seen.authBeforeTls = true;
        socket.write("235 ok\r\n");
      } else if (line.startsWith("MAIL FROM") || line.startsWith("RCPT TO")) {
        socket.write("250 ok\r\n");
      } else if (line === "DATA") {
        inData = true;
        socket.write("354 go\r\n");
      } else if (line === "QUIT") socket.end("221 bye\r\n");
    }
  });
  if (!encrypted) socket.write("220 fake ESMTP\r\n");
}

interface Running {
  port: number;
  seen: Seen;
  close(): Promise<void>;
}
async function serve(mode: Mode, pair: Pair): Promise<Running> {
  const seen: Seen = { lines: [], authBeforeTls: false, authAfterTls: false, delivered: 0 };
  const sockets = new Set<net.Socket>();
  const onConn = (s: net.Socket, encrypted: boolean): void => {
    sockets.add(s);
    attach(s, seen, mode, pair, encrypted);
  };
  const server =
    mode === "implicit"
      ? tls.createServer({ cert: pair.cert, key: pair.key }, (s) => {
          s.write("220 fake ESMTP\r\n");
          sockets.add(s);
          attach(s, seen, mode, pair, true);
        })
      : net.createServer((s) => {
          onConn(s, false);
        });
  server.on("tlsClientError", () => undefined);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    port: (server.address() as net.AddressInfo).port,
    seen,
    close: () =>
      new Promise<void>((resolve) => {
        for (const s of sockets) s.destroy();
        server.close(() => {
          resolve();
        });
      }),
  };
}

const message = { to: "sara@example.net", subject: "Hi", html: "<p>Hi</p>", text: "Hi" };
const options = {
  host: "127.0.0.1",
  from: "noreply@example.com",
  user: "apikey",
  password: "fake-test-credential", // secret-scan:allow fake test fixture
  timeoutMs: 5000,
};

let good: Pair;
let wrongName: Pair;
let originalCas: string[];
let running: Running | undefined;

beforeAll(() => {
  good = makeCert("IP:127.0.0.1");
  wrongName = makeCert("DNS:other.invalid");
  originalCas = tls.getCACertificates("default");
});
afterEach(async () => {
  tls.setDefaultCACertificates(originalCas);
  await running?.close();
  running = undefined;
});
afterAll(() => {
  tls.setDefaultCACertificates(originalCas);
});

const trust = (pair: Pair): void => {
  tls.setDefaultCACertificates([...originalCas, pair.cert]);
};

describe("SMTP over TLS", () => {
  it("implicit TLS: delivers and authenticates over the encrypted connection", async () => {
    trust(good);
    running = await serve("implicit", good);
    const result = await new SmtpEmailProvider({
      ...options,
      port: running.port,
      security: "tls",
    }).send(message);
    expect(result.id).toMatch(/^<.+@example\.com>$/);
    expect(running.seen.authAfterTls).toBe(true);
    expect(running.seen.delivered).toBe(1);
  });

  it("STARTTLS: upgrades first, and the credentials are sent only after the upgrade", async () => {
    trust(good);
    running = await serve("starttls", good);
    await new SmtpEmailProvider({ ...options, port: running.port, security: "starttls" }).send(
      message,
    );
    const order = running.seen.lines;
    expect(order.indexOf("STARTTLS")).toBeGreaterThan(-1);
    expect(order.indexOf("AUTH <redacted>")).toBeGreaterThan(order.indexOf("STARTTLS"));
    expect(running.seen.authBeforeTls).toBe(false);
    expect(running.seen.authAfterTls).toBe(true);
    expect(running.seen.delivered).toBe(1);
  });

  it("refuses a certificate no trusted authority signed, and sends no credentials", async () => {
    running = await serve("implicit", good);
    await expect(
      new SmtpEmailProvider({ ...options, port: running.port, security: "tls" }).send(message),
    ).rejects.toThrow(/self[- ]signed|unable to verify|certificate/i);
    expect(running.seen.authAfterTls).toBe(false);
    expect(running.seen.authBeforeTls).toBe(false);
    expect(running.seen.delivered).toBe(0);
  });

  it("refuses an untrusted certificate after STARTTLS, and sends no credentials", async () => {
    running = await serve("starttls", good);
    await expect(
      new SmtpEmailProvider({ ...options, port: running.port, security: "starttls" }).send(message),
    ).rejects.toThrow(/self[- ]signed|unable to verify|certificate/i);
    expect(running.seen.authBeforeTls).toBe(false);
    expect(running.seen.authAfterTls).toBe(false);
    expect(running.seen.delivered).toBe(0);
  });

  it("refuses a trusted certificate that is for another host name", async () => {
    trust(wrongName);
    running = await serve("implicit", wrongName);
    await expect(
      new SmtpEmailProvider({ ...options, port: running.port, security: "tls" }).send(message),
    ).rejects.toThrow(/altnames|hostname|certificate/i);
    expect(running.seen.delivered).toBe(0);
    expect(running.seen.authAfterTls).toBe(false);
  });

  it("STARTTLS: stops when the server does not offer it, and never sends credentials in clear", async () => {
    trust(good);
    running = await serve("starttls-not-offered", good);
    const error: unknown = await new SmtpEmailProvider({
      ...options,
      port: running.port,
      security: "starttls",
    })
      .send(message)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SmtpError);
    expect((error as SmtpError).step).toBe("starttls");
    expect(running.seen.authBeforeTls).toBe(false);
    expect(running.seen.delivered).toBe(0);
    expect((error as SmtpError).message).not.toContain("fake-test-credential");
  });
});
