import { describe, expect, it } from "vitest";
import { authorizeCron, MIN_CRON_SECRET_LENGTH, readTrackingLimit } from "./cron-jobs";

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

describe("authorizeCron: hardening (negative cases)", () => {
  const env = { CRON_SECRET: SECRET };
  it("refuses near-miss headers", () => {
    for (const header of [
      "",
      " ",
      "Bearer",
      "Bearer ",
      `bearer ${SECRET}`,
      `BEARER ${SECRET}`,
      `Bearer  ${SECRET}`,
      ` Bearer ${SECRET}`,
      `Bearer ${SECRET} `,
      `Basic ${SECRET}`,
      `Bearer ${SECRET}\n`,
      `Bearer ${SECRET.slice(0, -1)}`,
      `Bearer ${"é".repeat(16)}`, // same byte length as the secret, different bytes
    ]) {
      expect(authorizeCron(header, env)).toBe("unauthorized");
    }
  });
  it("is closed for a secret one character under the minimum, and open to the exact minimum", () => {
    const short = "k".repeat(MIN_CRON_SECRET_LENGTH - 1);
    expect(authorizeCron(`Bearer ${short}`, { CRON_SECRET: short })).toBe("not-configured");
    const exact = "k".repeat(MIN_CRON_SECRET_LENGTH);
    expect(authorizeCron(`Bearer ${exact}`, { CRON_SECRET: exact })).toBe("ok");
  });
  it("is closed for an empty or blank secret, even when the header is empty too", () => {
    expect(authorizeCron("Bearer ", { CRON_SECRET: "" })).toBe("not-configured");
    expect(authorizeCron(null, { CRON_SECRET: undefined })).toBe("not-configured");
  });
  it("never returns the secret in its answer", () => {
    expect(JSON.stringify(authorizeCron(`Bearer ${SECRET}`, env))).not.toContain(SECRET);
    expect(JSON.stringify(authorizeCron("Bearer wrong", env))).not.toContain(SECRET);
  });
});

describe("readTrackingLimit: hardening", () => {
  it("is off for anything that is not plain digits", () => {
    for (const raw of ["-1", "+5", "1e3", "0x10", "١٢", "9".repeat(30), "NaN", "5 5", "five"]) {
      expect(readTrackingLimit({ AI_TRACKING_LIMIT: raw })).toBeNull();
    }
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
