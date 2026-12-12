import { describe, expect, it } from "vitest";
import { correlatedReadinessFixture } from "./readiness-correlation.fixture";

function capture() {
  const lines: string[] = [];
  return { lines, sink: (line: string) => lines.push(line) };
}

describe("offline readiness correlation", () => {
  it("matches the fixed 503 to one allowlisted local log without passing through a raw error", async () => {
    const { lines, sink } = capture();
    const privateMarker = "fixture-internal-reason-should-not-leave-the-probe";
    const check = () => Promise.reject(new Error(privateMarker));
    const response = await correlatedReadinessFixture(check, sink);
    const raw = await response.text();
    const id = response.headers.get("x-request-id");
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(id).toMatch(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/);
    expect(JSON.parse(raw)).toEqual({ status: "unavailable", request_id: id });
    expect(lines).toHaveLength(1);
    const { time, ...fields } = JSON.parse(lines[0] ?? "{}") as Record<string, unknown>;
    expect(typeof time).toBe("string");
    expect(fields).toEqual({
      level: "error",
      msg: "readiness probe unavailable",
      request_id: id,
    });
    expect([raw, ...lines].join("\n")).not.toContain(privateMarker);
  });

  it("returns no-store success, never emits a failure log, and generates a new ID per probe", async () => {
    const { lines, sink } = capture();
    const check = () => Promise.resolve();
    const [first, second] = await Promise.all([
      correlatedReadinessFixture(check, sink),
      correlatedReadinessFixture(check, sink),
    ]);
    const id = first.headers.get("x-request-id");
    expect(id).toBeTruthy();
    expect(second.headers.get("x-request-id")).toBeTruthy();
    expect(second.headers.get("x-request-id")).not.toBe(id);
    expect(first.status).toBe(200);
    expect(first.headers.get("cache-control")).toBe("no-store");
    expect(await first.json()).toEqual({ status: "ready" });
    expect(lines).toEqual([]);
  });
});
