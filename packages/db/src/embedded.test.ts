import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  ARABIC_SEARCH_EXPECTED,
  ARABIC_SORTED_EXPECTED,
  checkCapabilities,
  type CapabilityReport,
} from "./capabilities.js";
import { startEmbeddedPostgres, type EmbeddedHandle } from "./embedded.js";

let dir: string;
let pgx: EmbeddedHandle;
let report: CapabilityReport;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "pg-embedded-"));
  pgx = await startEmbeddedPostgres({ dataDir: join(dir, "data"), persistent: false });
  report = await checkCapabilities(pgx.adminConfig);
  console.log("EMBEDDED CAPABILITY REPORT " + JSON.stringify(report));
}, 90_000);

afterAll(async () => {
  await pgx.stop();
  await rm(dir, { recursive: true, force: true });
});

describe("embedded postgres (dev only)", () => {
  it("runs PostgreSQL 18 with UTF8 encoding", () => {
    expect(report.versionNum).toBeGreaterThanOrEqual(180000);
    expect(report.versionNum).toBeLessThan(190000);
    expect(report.encoding).toBe("UTF8");
  });
  it("supports gen_random_uuid and citext", () => {
    expect(report.genRandomUuid).toMatch(/^[0-9a-f-]{36}$/);
    expect(report.citextCaseInsensitive).toBe(true);
  });
  it("enforces RLS and FORCE RLS for a non-superuser that does not own the table", () => {
    expect(report.rls.relRowSecurity).toBe(true);
    expect(report.rls.relForceRowSecurity).toBe(true);
    expect(report.rls.appUserIsSuperuser).toBe(false);
    expect(report.rls.appUserOwnsTable).toBe(false);
    expect(report.rls.superuserSeesAll).toBe(2);
    expect(report.rls.noContextRows).toBe(0);
    expect(report.rls.ownRows).toEqual(["u1"]);
    expect(report.rls.crossUserInsertBlocked).toBe(true);
    expect(report.rls.crossUserUpdateCount).toBe(0);
    expect(report.rls.ownerWithoutContextRows).toBe(0);
  });
  it("keeps set_config transaction-local", () => {
    expect(report.setConfigAfterCommit).toBe("");
  });
  it("raises from an append-only trigger on UPDATE and DELETE", () => {
    expect(report.appendOnly.updateError).toContain("append-only");
    expect(report.appendOnly.deleteError).toContain("append-only");
  });
  it("supports advisory locks", () => {
    expect(report.advisory).toEqual({
      first: true,
      secondWhileHeld: false,
      secondAfterRelease: true,
      xact: true,
    });
  });
  it("stores, compares and orders Arabic text correctly", () => {
    expect(report.arabic.roundTripOk).toBe(true);
    expect(report.arabic.charLengths).toEqual(report.arabic.expectedCharLengths);
    expect(report.arabic.diacriticsDistinct).toBe(true);
    expect(report.arabic.defaultOrderAlefBeforeBa).toBe(true);
    expect(report.arabic.codepointOrder).toEqual(report.arabic.expectedCodepointOrder);
    expect(report.arabic.sortedWords).toEqual(ARABIC_SORTED_EXPECTED);
    expect(report.arabic.search).toEqual(ARABIC_SEARCH_EXPECTED);
  });
});
