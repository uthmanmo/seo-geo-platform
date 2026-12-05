import { describe, expect, it } from "vitest";
import { ADMIN_SECTIONS } from "./admin-shell";

describe("admin shell", () => {
  it("lists the staff sections", () => {
    expect(ADMIN_SECTIONS.map((section) => section.path)).toEqual([
      "/admin/users",
      "/admin/workspaces",
      "/admin/flags",
      "/admin/jobs",
      "/admin/audit",
    ]);
  });
});
