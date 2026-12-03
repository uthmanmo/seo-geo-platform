import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { adminMutationAllowed, canArchive, showBalance } from "./workspace";

describe("workspace display", () => {
  it("renders the API balance string and does not compute one", () => {
    expect(showBalance({ balanceLabel: "10" })).toBe("10");
    const source = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), "workspace.ts"),
      "utf8",
    );
    const body = source.slice(source.indexOf("function showBalance"));
    expect(body).not.toMatch(/balanceLabel\s*[+\-*/]/);
  });

  it("hides archive from viewers and requires a staff reason", () => {
    expect(canArchive("viewer")).toBe(false);
    expect(canArchive("editor")).toBe(true);
    expect(adminMutationAllowed(false, "because")).toBe(false);
    expect(adminMutationAllowed(true, "   ")).toBe(false);
    expect(adminMutationAllowed(true, "retry dead letter")).toBe(true);
  });
});
