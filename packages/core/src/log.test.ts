import { describe, expect, it } from "vitest";
import { createLogger, redact, redactString, REDACTED } from "./log.ts";

function capture(level?: "debug" | "info" | "warn" | "error") {
  const lines: string[] = [];
  const log = createLogger({
    sink: (l) => lines.push(l),
    now: () => new Date("2026-12-04T00:00:00Z"),
    ...(level === undefined ? {} : { level }),
  });
  return { lines, log };
}

describe("redaction", () => {
  it("hides values under secret-looking keys, at any depth and in arrays", () => {
    const out = redact({
      password: "hunter2hunter2",
      user: { Email: "a@b.co", displayName: "Ali", nested: { apiKey: "k" } },
      list: [{ sessionToken: "t" }, { ok: 1 }],
      headers: { Authorization: "x", cookie: "y", "x-request-id": "r1" },
      databaseUrl: "postgres://u:p@h/db",
    });
    expect(out).toEqual({
      password: REDACTED,
      user: { Email: REDACTED, displayName: "Ali", nested: { apiKey: REDACTED } },
      list: [{ sessionToken: REDACTED }, { ok: 1 }],
      headers: { Authorization: REDACTED, cookie: REDACTED, "x-request-id": "r1" },
      databaseUrl: REDACTED,
    });
  });

  it("hides credential-shaped values inside free text", () => {
    const text = redactString(
      "call failed: Bearer abcdef123456789 for bob@example.com via postgres://app:s3cr3t@db.internal:5432/x token ghp_abcdefghijklmnopqrstuv and eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc",
    );
    expect(text).not.toMatch(/abcdef123456789|bob@|s3cr3t|ghp_|eyJhbGci/);
    expect(text).toContain("call failed");
  });

  it("hides long hex strings such as token hashes and keeps short ids", () => {
    expect(redactString(`h=${"a1".repeat(32)} id=42`)).toBe(`h=${REDACTED} id=42`);
  });

  it("keeps an Error's name and redacted message but never its stack", () => {
    const out = redact({ err: new Error("bad login for a@b.co") }) as { err: unknown };
    expect(out.err).toEqual({ name: "Error", message: `bad login for ${REDACTED}` });
  });

  it("survives cycles and deep objects", () => {
    const a: Record<string, unknown> = { name: "x" };
    a.self = a;
    expect(() => redact(a)).not.toThrow();
    let deep: Record<string, unknown> = { v: 1 };
    for (let i = 0; i < 20; i += 1) deep = { d: deep };
    expect(JSON.stringify(redact(deep))).toContain("[truncated]");
  });

  it("does not mistake a count for a secret", () => {
    expect(redact({ sessions_count: 3 })).toEqual({ sessions_count: 3 });
  });
});

describe("logger", () => {
  it("writes one JSON line and redacts what the caller passes", () => {
    const { lines, log } = capture();
    log.info("signed in", { userId: "u1", password: "x", note: "mail me at a@b.co" });
    expect(lines).toHaveLength(1);
    const row = JSON.parse(lines[0] ?? "{}") as Record<string, unknown>;
    expect(row).toEqual({
      userId: "u1",
      password: REDACTED,
      note: `mail me at ${REDACTED}`,
      level: "info",
      time: "2026-12-04T00:00:00.000Z",
      msg: "signed in",
    });
  });

  it("filters by level and does not let fields overwrite level, time or msg", () => {
    const { lines, log } = capture("warn");
    log.info("quiet");
    log.error("loud", { level: "debug", msg: "fake", time: "never" });
    expect(lines).toHaveLength(1);
    const row = JSON.parse(lines[0] ?? "{}") as Record<string, string>;
    expect(row.level).toBe("error");
    expect(row.msg).toBe("loud");
    expect(row.time).toBe("2026-12-04T00:00:00.000Z");
  });

  it("child loggers keep their base fields, redacted", () => {
    const { lines, log } = capture();
    log.child({ requestId: "r1", token: "t" }).info("hi");
    expect(JSON.parse(lines[0] ?? "{}")).toMatchObject({ requestId: "r1", token: REDACTED });
  });
});
