import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Credit ledger settings (see the credit ledger ADR). Every number lives in ledger.defaults.json or the environment. */
export interface LedgerConfig {
  reservationDefaultMinutes: number;
  reservationMaxHours: number;
  maxAmountPerOperation: number;
  /** Unit conversion, kept in the defaults file so the module has no numeric literals. */
  minutesPerHour: number;
}

type Env = Record<string, string | undefined>;

function loadDefaults(): LedgerConfig {
  const path = join(dirname(fileURLToPath(import.meta.url)), "ledger.defaults.json");
  return JSON.parse(readFileSync(path).toString()) as LedgerConfig;
}

function positiveIntFrom(env: Env, key: string, fallback: number): number {
  const raw = env[key];
  if (raw === undefined || raw === "") return fallback;
  if (!/^\d+$/.test(raw)) throw new Error(`invalid ${key}`);
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`invalid ${key}`);
  return value;
}

export function readLedgerConfig(env: Env = process.env): LedgerConfig {
  const defaults = loadDefaults();
  const config: LedgerConfig = {
    reservationDefaultMinutes: positiveIntFrom(
      env,
      "LEDGER_RESERVATION_DEFAULT_MINUTES",
      defaults.reservationDefaultMinutes,
    ),
    reservationMaxHours: positiveIntFrom(
      env,
      "LEDGER_RESERVATION_MAX_HOURS",
      defaults.reservationMaxHours,
    ),
    maxAmountPerOperation: positiveIntFrom(
      env,
      "LEDGER_MAX_AMOUNT",
      defaults.maxAmountPerOperation,
    ),
    minutesPerHour: defaults.minutesPerHour,
  };
  if (config.reservationDefaultMinutes > config.reservationMaxHours * config.minutesPerHour) {
    throw new Error("default reservation expiry exceeds the maximum");
  }
  return config;
}

/** Minutes until a reservation expires: the config default, or the request if it is within the maximum. */
export function reservationExpiryMinutes(
  config: LedgerConfig,
  requested: number | undefined,
): number {
  if (requested === undefined) return config.reservationDefaultMinutes;
  if (!Number.isSafeInteger(requested) || requested < 1) throw new Error("invalid expiry");
  if (requested > config.reservationMaxHours * config.minutesPerHour) {
    throw new Error("expiry is above the configured maximum");
  }
  return requested;
}
