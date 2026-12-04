import { describe, expect, it } from "vitest";
import { toScreenRole } from "./workspace-context";

describe("toScreenRole", () => {
  it("maps member to editor and keeps the other roles", () => {
    expect(toScreenRole("member")).toBe("editor");
    expect(toScreenRole("viewer")).toBe("viewer");
    expect(toScreenRole("admin")).toBe("admin");
    expect(toScreenRole("owner")).toBe("owner");
  });
});
