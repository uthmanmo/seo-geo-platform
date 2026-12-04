import { describe, expect, it } from "vitest";
import { parseErrorEnvelope, publicError, retryAfterSeconds } from "./errors.ts";

describe("error envelope", () => {
  it("parses the public error shape and ignores malformed bodies", () => {
    expect(
      parseErrorEnvelope({
        error: {
          code: "rate_limited",
          message_key: "errors.rateLimited",
          message: "Too many requests.",
          request_id: "req_123",
        },
      }),
    ).toEqual({
      code: "rate_limited",
      messageKey: "errors.rateLimited",
      message: "Too many requests.",
      requestId: "req_123",
    });
    expect(parseErrorEnvelope({ error: { code: "x" } })).toBeNull();
  });

  it("reads Retry-After delta-seconds", () => {
    expect(retryAfterSeconds("30")).toBe(30);
    expect(retryAfterSeconds("Wed, 21 Oct 2015 07:28:00 GMT")).toBeNull();
    expect(retryAfterSeconds(null)).toBeNull();
  });

  it("hides stacks and messages in production", () => {
    const error = new Error("db password leaked in message");
    error.stack = "Error: secret\n    at internal (/app/secret.ts:1:1)";
    const shown = publicError(error, true, "req_prod");
    expect(shown).toEqual({ requestId: "req_prod" });
    expect(JSON.stringify(shown)).not.toContain("secret");
    expect(JSON.stringify(shown)).not.toContain("password");
    expect(publicError(error, false, "req_dev").detail).toBe("db password leaked in message");
  });
});
