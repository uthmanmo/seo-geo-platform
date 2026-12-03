import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { readLedgerConfig, reservationExpiryMinutes } from "./ledger";

describe("ledger config", () => {
  it("has no numeric literals in the module except 0 and 1, all other numbers come from the defaults file or env", () => {
    const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "ledger.ts"), "utf8");
    expect(source.replace(/\\d/g, "")).not.toMatch(/[2-9]|\d\d/);
  });

  it("reads the approved defaults: 15 minute default, 24 hour maximum", () => {
    const config = readLedgerConfig({});
    expect(config.reservationDefaultMinutes).toBe(15);
    expect(config.reservationMaxHours).toBe(24);
    expect(config.maxAmountPerOperation).toBe(1_000_000_000);
  });

  it("allows env overrides and rejects bad values", () => {
    expect(
      readLedgerConfig({ LEDGER_RESERVATION_DEFAULT_MINUTES: "5" }).reservationDefaultMinutes,
    ).toBe(5);
    expect(() => readLedgerConfig({ LEDGER_RESERVATION_MAX_HOURS: "x" })).toThrow(/invalid/);
    expect(() => readLedgerConfig({ LEDGER_RESERVATION_DEFAULT_MINUTES: "0" })).toThrow(/invalid/);
    expect(() =>
      readLedgerConfig({
        LEDGER_RESERVATION_DEFAULT_MINUTES: "100000",
        LEDGER_RESERVATION_MAX_HOURS: "1",
      }),
    ).toThrow(/exceeds/);
  });

  it("uses the default when no expiry is requested and rejects a request above the maximum", () => {
    const config = readLedgerConfig({});
    expect(reservationExpiryMinutes(config, undefined)).toBe(config.reservationDefaultMinutes);
    expect(reservationExpiryMinutes(config, config.reservationDefaultMinutes)).toBe(
      config.reservationDefaultMinutes,
    );
    expect(() =>
      reservationExpiryMinutes(config, config.reservationMaxHours * config.minutesPerHour + 1),
    ).toThrow(/maximum/);
    expect(() => reservationExpiryMinutes(config, 0)).toThrow(/invalid/);
  });
});
