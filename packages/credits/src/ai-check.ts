// ADR-016 slice 4: manual AI check, paid with credits (owner decision 2026-12-09: credits stay for
// manual checks). Reserve first, call the engine once, then commit the amount for what came back or
// release. Same shape as ADR-015. The caller passes the engine call in, so this module has no
// provider dependency and no network.
import type { AiQuota } from "./ai-quota.ts";
import type { Ledger } from "./ledger.ts";

export interface ManualCheckResult {
  /** Samples the engine returned. */
  returned: number;
  /** The caller's own result, unchanged. */
  data?: unknown;
}

export type ManualCheckOutcome =
  | { replay: false; refused: true; reason: "monthly_check_limit"; used: number; limit: number }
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
    /** Monthly check cap (owner 2026-12-09 12:53). Left out means no cap is applied. */
    cap?: { quota: AiQuota; plan: string; now?: Date };
  },
): Promise<ManualCheckOutcome> {
  const base = `check:${input.checkId}`;
  const period = (input.cap?.now ?? new Date()).toISOString().slice(0, 7);
  const refuse = (used: number, limit: number): ManualCheckOutcome => ({
    replay: false,
    refused: true,
    reason: "monthly_check_limit",
    used,
    limit,
  });
  // Early refusal writes nothing and spends nothing.
  if (input.cap !== undefined) {
    const u = await input.cap.quota.checkUsage(
      input.workspaceId,
      input.cap.plan,
      period,
      input.checkId,
    );
    if (u.limit !== null && u.used >= u.limit && u.counted !== true) return refuse(u.used, u.limit);
  }
  const held = await ledger.reserve(input.workspaceId, {
    amount: input.price,
    key: `${base}:reserve`,
  });
  // A repeated request must not call the engine again: that would cost real money twice.
  if (held.replay) return { replay: true, charged: null };
  // The count above and the reserve are two steps, so count again with this check included. Two checks
  // racing at the last slot can both be refused; they can never both pass. A refusal releases in full.
  if (input.cap !== undefined) {
    const u = await input.cap.quota.checkUsage(input.workspaceId, input.cap.plan, period);
    if (u.limit !== null && u.used > u.limit) {
      await ledger.release(input.workspaceId, held.reservationId, `${base}:release`);
      return refuse(u.used - 1, u.limit);
    }
  }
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
