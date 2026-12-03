import { fireEvent, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { AuditTrail, BulkBar, FilterBar } from "./data-tools";

function Harness({ archive }: { archive: boolean }) {
  const [picked, setPicked] = useState(false);
  return (
    <div dir="rtl">
      <FilterBar
        searchLabel="Search sites"
        query=""
        chips={[
          {
            id: "status",
            label: "Ready for first audit (coming soon)",
            href: "?f[status]=pending",
          },
        ]}
      />
      <table>
        <tbody>
          <tr>
            <td>
              <input
                type="checkbox"
                aria-label="example.com"
                checked={picked}
                onChange={() => {
                  setPicked(true);
                }}
              />
            </td>
          </tr>
        </tbody>
      </table>
      {picked ? <BulkBar countLabel="1" {...(archive ? { actionLabel: "Archive" } : {})} /> : null}
      <AuditTrail title="Audit log" events={[{ id: "1", summary: "site.created" }]} />
    </div>
  );
}

describe("data tools", () => {
  it("has no serious or critical axe violations in RTL", async () => {
    const { container } = render(<Harness archive />);
    const results = await axe.run(container);
    const serious = results.violations.filter(
      (item) => item.impact === "serious" || item.impact === "critical",
    );
    expect(serious).toEqual([]);
    expect(container.querySelector("[dir='rtl']")).not.toBeNull();
  });

  it("shows archive only after a row is selected", () => {
    render(<Harness archive />);
    expect(screen.queryByRole("button", { name: "Archive" })).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: "example.com" }));
    expect(screen.getByRole("button", { name: "Archive" })).toBeInTheDocument();
  });

  it("hides archive from a viewer", () => {
    render(<Harness archive={false} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "example.com" }));
    expect(screen.queryByRole("button", { name: "Archive" })).toBeNull();
  });
});
