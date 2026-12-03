import { describe, expect, it } from "vitest";
import {
  ARABIC_SEARCH_EXPECTED,
  ARABIC_SORTED_EXPECTED,
  checkCapabilities,
} from "./capabilities.js";

// Runs only when CI_DATABASE_URL points at the PostgreSQL service container.
// The CI container is the authority for RLS and other database behavior.
const url = process.env.CI_DATABASE_URL;

// The CI smoke step sets REQUIRE_CI_DATABASE=1 so the container test can never be skipped silently.
describe.runIf(process.env.REQUIRE_CI_DATABASE === "1")("CI guard", () => {
  it("CI_DATABASE_URL is set, so the service container test is not skipped", () => {
    expect(url).toBeDefined();
  });
});

describe.skipIf(url === undefined)("CI postgres service container", () => {
  it("connects and passes the same capability checks as the embedded build", async () => {
    const u = new URL(url ?? "postgres://x");
    const report = await checkCapabilities({
      host: u.hostname,
      port: Number(u.port || 5432),
      user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
      database: u.pathname.slice(1) || "postgres",
    });
    console.log("CI CONTAINER VERSION: " + report.version);
    console.log("CI CONTAINER CAPABILITY REPORT " + JSON.stringify(report));
    expect(report.versionNum).toBeGreaterThanOrEqual(180000);
    expect(report.versionNum).toBeLessThan(190000);
    expect(report.encoding).toBe("UTF8");
    expect(report.citextCaseInsensitive).toBe(true);
    expect(report.rls.relForceRowSecurity).toBe(true);
    expect(report.rls.appUserIsSuperuser).toBe(false);
    expect(report.rls.appUserOwnsTable).toBe(false);
    expect(report.rls.superuserSeesAll).toBe(2);
    expect(report.rls.noContextRows).toBe(0);
    expect(report.rls.ownRows).toEqual(["u1"]);
    expect(report.rls.crossUserInsertBlocked).toBe(true);
    expect(report.rls.crossUserUpdateCount).toBe(0);
    expect(report.rls.ownerWithoutContextRows).toBe(0);
    expect(report.setConfigAfterCommit).toBe("");
    expect(report.appendOnly.updateError).toContain("append-only");
    expect(report.appendOnly.deleteError).toContain("append-only");
    expect(report.advisory).toEqual({
      first: true,
      secondWhileHeld: false,
      secondAfterRelease: true,
      xact: true,
    });
    expect(report.arabic.roundTripOk).toBe(true);
    expect(report.arabic.charLengths).toEqual(report.arabic.expectedCharLengths);
    expect(report.arabic.diacriticsDistinct).toBe(true);
    expect(report.arabic.defaultOrderAlefBeforeBa).toBe(true);
    expect(report.arabic.codepointOrder).toEqual(report.arabic.expectedCodepointOrder);
    expect(report.arabic.sortedWords).toEqual(ARABIC_SORTED_EXPECTED);
    expect(report.arabic.search).toEqual(ARABIC_SEARCH_EXPECTED);
  }, 60_000);
});
