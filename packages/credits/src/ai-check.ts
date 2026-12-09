// ADR-016 slice 4: manual AI check, paid with credits (owner decision 2026-12-09: credits stay for
// manual checks). Reserve first, call the engine once, then commit the amount for what came back or
// release. Same shape as ADR-015. The caller passes the engine call in, so this module has no
// provider dependency and no network.
import type { Ledger } from "./ledger.ts";

export interface ManualCheckResult {
  /** Samples the engine returned. */
  returned: number;
  /** The caller's own result, unchanged. */
  data?: unknown;
}

export type ManualCheckOutcome =
  | { replay: true; charged: null }
  | { replay: false; charged: number; returned: number; data: unknown };

/** Credits to charge: full price when every sample came back, proportional (rounded up) when some did, 0 when none. */
export function creditsForSamples(price: number, requested: number, returned: number): number {
  if (![price, requested, returned].every(Number.isSafeInteger) || price < 1 || requested < 1)
    throw new RangeError("invalid check amounts");
  if (returned < 0 || returned > requested)
    throw new RangeError("returned is outside 0..requested");
  return returned === requested ? price : Math.ceil((price * returned) / requested);
}

export async function runManualCheck(
  ledger: Ledger,
  input: {
    workspaceId: string;
    /** Unique per check, e.g. a uuid. Keys are check:<id>:reserve, :commit and :release. */
    checkId: string;
    /** From creditsForRun("check", class) in the providers package. */
    price: number;
    /** Samples asked for (3 for a check). */
    requested: number;
    /** The engine call. Called at most once per checkId. */
    run: () => Promise<{ returned: number; data?: unknown }>;
  },
): Promise<ManualCheckOutcome> {
  const base = `check:${input.checkId}`;
  const held = await ledger.reserve(input.workspaceId, {
    amount: input.price,
    key: `${base}:reserve`,
  });
  // A repeated request must not call the engine again: that would cost real money twice.
  if (held.replay) return { replay: true, charged: null };
  let result: { returned: number; data?: unknown };
  try {
    result = await input.run();
  } catch (error) {
    await ledger.release(input.workspaceId, held.reservationId, `${base}:release`);
    throw error;
  }
  let charged: number;
  try {
    charged = creditsForSamples(input.price, input.requested, result.returned);
  } catch (error) {
    await ledger.release(input.workspaceId, held.reservationId, `${base}:release`);
    throw error;
  }
  if (charged === 0) {
    await ledger.release(input.workspaceId, held.reservationId, `${base}:release`);
  } else {
    await ledger.commit(input.workspaceId, held.reservationId, charged, `${base}:commit`);
  }
  return { replay: false, charged, returned: result.returned, data: result.data };
}
