import { formatNumber, type NumberingSystem } from "@seo-geo/i18n";
import type { CreditsPayload } from "../mocks/workspace";

/**
 * Reads the balance for a workspace the caller has already proven membership of (the ledger read
 * itself does not check users). A failed read gives null, so the page shows no number rather than a
 * wrong one.
 */
export async function readBalanceLabel(
  workspaceId: string,
  lang: "ar" | "en",
  read: (workspaceId: string) => Promise<number>,
  digits: NumberingSystem = "latn",
): Promise<CreditsPayload | null> {
  try {
    const balance = await read(workspaceId);
    if (!Number.isSafeInteger(balance) || balance < 0) return null;
    return { balanceLabel: formatNumber(balance, lang, digits) };
  } catch {
    return null;
  }
}
