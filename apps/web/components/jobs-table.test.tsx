import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { JobsTable } from "./jobs-table";

const labels = {
  queue: "Queue",
  queued: "Queued",
  running: "Running",
  succeeded: "Succeeded",
  failed: "Failed",
  dead: "Stopped after retries",
  empty: "No jobs",
};

describe("JobsTable", () => {
  it("shows the state counts of each queue and marks a queue with dead jobs", () => {
    const { container } = render(
      <JobsTable
        labels={labels}
        rows={[
          { queue: "system.test", queued: 0, running: 1, succeeded: 4, failed: 2, dead: 1 },
          {
            queue: "credits.expire-stale",
            queued: 0,
            running: 0,
            succeeded: 0,
            failed: 0,
            dead: 0,
          },
        ]}
      />,
    );
    expect(screen.getByRole("columnheader", { name: "Stopped after retries" })).toBeTruthy();
    const dead = container.querySelectorAll('tr[data-dead="true"]');
    expect(dead).toHaveLength(1);
    expect(dead[0]?.textContent).toContain("system.test");
    expect(screen.getByRole("rowheader", { name: "system.test" }).getAttribute("dir")).toBe("ltr");
  });
  it("shows the empty text with no queues", () => {
    render(<JobsTable labels={labels} rows={[]} />);
    expect(screen.getByText("No jobs")).toBeTruthy();
  });
});
