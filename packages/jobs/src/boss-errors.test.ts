import { afterEach, describe, expect, it, vi } from "vitest";
import { reportInstallError } from "./boss.js";

describe("reportInstallError", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("writes the error name and code, never the message", () => {
    const write = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    const err = Object.assign(
      new Error("password authentication failed for postgres://u:secret@h/db"),
      {
        code: "28P01",
      },
    );
    reportInstallError(err);
    const out = String(write.mock.calls[0]?.[0]);
    expect(out).toContain("queue error Error code=28P01");
    expect(out).not.toContain("secret");
    expect(out).not.toContain("postgres://");
  });

  it("does not throw on a non-error value", () => {
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    expect(() => {
      reportInstallError(null);
    }).not.toThrow();
    expect(() => {
      reportInstallError("x");
    }).not.toThrow();
  });
});
