import { describe, expect, it } from "vitest";
import { authorizeCron, readTrackingLimit } from "./cron-jobs";

const SECRET = "x".repeat(32);

describe("authorizeCron", () => {
  it("is closed when the secret is unset or short", () => {
    expect(authorizeCron(`Bearer ${SECRET}`, {})).toBe("not-configured");
    expect(authorizeCron("Bearer short", { CRON_SECRET: "short" })).toBe("not-configured");
  });
  it("accepts only the exact bearer token", () => {
    const env = { CRON_SECRET: SECRET };
    expect(authorizeCron(`Bearer ${SECRET}`, env)).toBe("ok");
    expect(authorizeCron(null, env)).toBe("unauthorized");
    expect(authorizeCron(SECRET, env)).toBe("unauthorized");
    expect(authorizeCron(`Bearer ${"y".repeat(32)}`, env)).toBe("unauthorized");
    expect(authorizeCron(`Bearer ${SECRET}x`, env)).toBe("unauthorized");
  });
});

describe("readTrackingLimit", () => {
  it("is off unless a whole number of 1 or more", () => {
    expect(readTrackingLimit({})).toBeNull();
    expect(readTrackingLimit({ AI_TRACKING_LIMIT: "" })).toBeNull();
    expect(readTrackingLimit({ AI_TRACKING_LIMIT: "0" })).toBeNull();
    expect(readTrackingLimit({ AI_TRACKING_LIMIT: "2.5" })).toBeNull();
    expect(readTrackingLimit({ AI_TRACKING_LIMIT: "25" })).toBe(25);
  });
});
