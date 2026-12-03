import { describe, expect, it } from "vitest";
import { ADMIN_SECTIONS, isStaff } from "./admin-shell";

describe("admin shell", () => {
  it("lists the staff sections and refuses everyone else", () => {
    expect(ADMIN_SECTIONS.map((section) => section.path)).toEqual([
      "/admin/users",
      "/admin/workspaces",
      "/admin/flags",
      "/admin/jobs",
      "/admin/audit",
    ]);
    expect(isStaff("1")).toBe(true);
    expect(isStaff(undefined)).toBe(false);
    expect(isStaff("true")).toBe(false);
  });
});
