import { describe, expect, it } from "vitest";
import { loadJobOverview } from "./job-overview";

describe("loadJobOverview", () => {
  it("returns the rows the reader gives, for the user it was asked about", async () => {
    const seen: string[] = [];
    const rows = [{ queue: "q", queued: 1, running: 0, succeeded: 2, failed: 0, dead: 0 }];
    const out = await loadJobOverview("u1", (id) => {
      seen.push(id);
      return Promise.resolve(rows);
    });
    expect(out).toEqual({ kind: "ok", rows });
    expect(seen).toEqual(["u1"]);
  });
  it("shows unavailable, with no detail, when the reader fails (not staff, database down)", async () => {
    const out = await loadJobOverview("u1", () => Promise.reject(new Error("secret detail")));
    expect(out).toEqual({ kind: "unavailable" });
    expect(JSON.stringify(out)).not.toContain("secret");
  });
});
