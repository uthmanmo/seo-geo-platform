import { describe, expect, it } from "vitest";
import { readJobsSettings } from "./jobs-config.js";
import { startWorker } from "./worker.js";

const NOWHERE = { host: "127.0.0.1", port: 1, user: "x", password: "x", database: "x" };
const DISPATCH = {
  AUDIT_DISPATCH_CRON: "*/5 * * * *",
  AUDIT_DISPATCH_MIN_AGE_SECONDS: "60",
  AUDIT_DISPATCH_LIMIT: "50",
};
const REAPER = {
  AUDIT_REAPER_CRON: "*/10 * * * *",
  AUDIT_REAPER_MARGIN_SECONDS: "300",
  AUDIT_REAPER_LIMIT: "20",
};

const RETENTION = {
  AUDIT_RETENTION_CRON: "0 3 * * *",
  AUDIT_RETENTION_AGE_DAYS: "90",
  AUDIT_RETENTION_LIMIT: "100",
};

describe("jobs settings", () => {
  it("retention: dormant by default, on with a full set, age below 1 day refused", () => {
    expect(readJobsSettings({}).retention).toBeUndefined();
    expect(readJobsSettings(RETENTION).retention).toEqual({
      cron: "0 3 * * *",
      ageDays: 90,
      limit: 100,
    });
    expect(() => readJobsSettings({ ...RETENTION, AUDIT_RETENTION_AGE_DAYS: "0" })).toThrow(
      "AUDIT_RETENTION_AGE_DAYS",
    );
    expect(() => readJobsSettings({ AUDIT_RETENTION_CRON: "0 3 * * *" })).toThrow(
      /AUDIT_RETENTION_AGE_DAYS, AUDIT_RETENTION_LIMIT/,
    );
  });

  it("nothing set: both jobs stay dormant (no defaults in code)", () => {
    expect(readJobsSettings({})).toEqual({});
    expect(readJobsSettings({ AUDIT_DISPATCH_CRON: "  ", AUDIT_REAPER_LIMIT: "" })).toEqual({});
  });

  it("a full set turns the job on, each job independently", () => {
    expect(readJobsSettings(DISPATCH)).toEqual({
      dispatch: { cron: "*/5 * * * *", minAgeSeconds: 60, limit: 50 },
    });
    expect(readJobsSettings(REAPER)).toEqual({
      reaper: { cron: "*/10 * * * *", marginSeconds: 300, limit: 20 },
    });
    expect(Object.keys(readJobsSettings({ ...DISPATCH, ...REAPER })).sort()).toEqual([
      "dispatch",
      "reaper",
    ]);
  });

  it("zero is allowed for min age and margin (explicit), not for limit", () => {
    expect(
      readJobsSettings({ ...DISPATCH, AUDIT_DISPATCH_MIN_AGE_SECONDS: "0" }).dispatch
        ?.minAgeSeconds,
    ).toBe(0);
    expect(() => readJobsSettings({ ...DISPATCH, AUDIT_DISPATCH_LIMIT: "0" })).toThrow(
      "AUDIT_DISPATCH_LIMIT",
    );
  });

  it("a partial set is refused and names the missing variables only", () => {
    expect(() => readJobsSettings({ AUDIT_REAPER_CRON: "*/10 * * * *" })).toThrow(
      /AUDIT_REAPER_MARGIN_SECONDS, AUDIT_REAPER_LIMIT/,
    );
  });

  it("invalid values are refused by variable name and the value is never echoed", () => {
    const secretLike = "VALUE-9431";
    for (const bad of [
      { ...REAPER, AUDIT_REAPER_MARGIN_SECONDS: `-${secretLike}` },
      { ...REAPER, AUDIT_REAPER_MARGIN_SECONDS: "-5" },
      { ...REAPER, AUDIT_REAPER_MARGIN_SECONDS: "1.5" },
      { ...REAPER, AUDIT_REAPER_LIMIT: "ten" },
      { ...REAPER, AUDIT_REAPER_CRON: `every-${secretLike}` },
    ]) {
      let message = "";
      try {
        readJobsSettings(bad);
      } catch (e) {
        message = (e as Error).message;
      }
      expect(message).toContain("AUDIT_REAPER_");
      expect(message).not.toContain(secretLike);
    }
  });

  it("the worker refuses to start on bad settings before it opens any connection", async () => {
    const err = await startWorker(NOWHERE, {
      env: { AUDIT_REAPER_CRON: "*/10 * * * *" },
    }).then(
      () => null,
      (e: unknown) => e as Error,
    );
    expect(err?.message).toContain("AUDIT_REAPER_MARGIN_SECONDS");
  });
});
