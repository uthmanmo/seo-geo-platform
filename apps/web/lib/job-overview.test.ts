import { describe, expect, it } from "vitest";
import { loadJobOverview } from "./job-overview";

describe("loadJobOverview", () => {
  it("never reads live queue counts in production (staff access is only a fixture)", async () => {
    expect(
      await loadJobOverview({ NODE_ENV: "production", DATABASE_URL: "postgres://x@127.0.0.1:1/x" }),
    ).toEqual({ kind: "unavailable" });
  });
  it("is unavailable with no database url or an unreachable database", async () => {
    expect(await loadJobOverview({ NODE_ENV: "development" })).toEqual({ kind: "unavailable" });
    expect(
      await loadJobOverview({
        NODE_ENV: "development",
        DATABASE_URL: "postgres://x@127.0.0.1:1/x",
      }),
    ).toEqual({ kind: "unavailable" });
  });
});
