import { describe, expect, it } from "vitest";
import { createLogger } from "@seo-geo/core";
import { bossErrorListener } from "./boss-errors.js";

describe("bossErrorListener", () => {
  it("writes one error line for a queue error", () => {
    const lines: string[] = [];
    const listener = bossErrorListener(createLogger({ sink: (l) => lines.push(l) }));
    listener(new Error("connection lost"));
    expect(lines).toHaveLength(1);
    const line = JSON.parse(lines[0] ?? "{}") as { level: string; msg: string; error: unknown };
    expect(line.level).toBe("error");
    expect(line.msg).toBe("queue error");
    expect(JSON.stringify(line.error)).toContain("connection lost");
  });

  it("redacts a connection string and a bearer token inside the error message", () => {
    const lines: string[] = [];
    const listener = bossErrorListener(createLogger({ sink: (l) => lines.push(l) }));
    listener(
      new Error(
        "connect failed postgres://app:s3cr3tpass@db.internal:5432/x Bearer abcdef123456789",
      ),
    );
    const text = lines.join("");
    expect(text).not.toContain("s3cr3tpass");
    expect(text).not.toContain("abcdef123456789");
  });

  it("never throws, even when the log sink throws or the value is odd", () => {
    const listener = bossErrorListener(
      createLogger({
        sink: () => {
          throw new Error("sink down");
        },
      }),
    );
    expect(() => {
      listener(new Error("x"));
    }).not.toThrow();
    expect(() => {
      listener(undefined);
    }).not.toThrow();
    expect(() => {
      listener({ circular: undefined });
    }).not.toThrow();
  });
});
