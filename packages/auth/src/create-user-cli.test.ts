import { describe, expect, it } from "vitest";
import { parseArgs } from "./create-user-cli.ts";

describe("user:create-verified parseArgs", () => {
  it("accepts email, password and an optional display name", () => {
    expect(parseArgs(["a@b.test", "0123456789"])).toEqual({
      email: "a@b.test",
      password: "0123456789",
      displayName: "a",
    });
    expect(parseArgs(["a@b.test", "0123456789", "The Owner"])?.displayName).toBe("The Owner");
  });

  it("refuses a bad email, a short password and extra arguments", () => {
    expect(parseArgs(["not-an-email", "0123456789"])).toBeNull();
    expect(parseArgs(["a@b.test", "short"])).toBeNull();
    expect(parseArgs(["a@b.test", "0123456789", "n", "x"])).toBeNull();
    expect(parseArgs([])).toBeNull();
  });
});
