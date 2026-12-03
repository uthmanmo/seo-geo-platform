import { render } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { AdminNav } from "./admin-nav";

describe("AdminNav", () => {
  it("has no serious or critical axe violations", async () => {
    const { container } = render(
      <div dir="rtl">
        <AdminNav
          label="Admin"
          items={[
            { href: "/ar/admin/users", label: "Users" },
            { href: "/ar/admin/audit", label: "Audit log" },
          ]}
        />
      </div>,
    );
    const results = await axe.run(container);
    const serious = results.violations.filter(
      (item) => item.impact === "serious" || item.impact === "critical",
    );
    expect(serious).toEqual([]);
  });
});
