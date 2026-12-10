import { createHash } from "node:crypto";
import type { Keyring } from "@seo-geo/core/crypto";
import type { selectProperty } from "./google-property-selection.ts";

type Inventory = Parameters<typeof selectProperty>[2];
type Entry = Inventory["entries"][number];
interface Binding extends Omit<Inventory, "entries" | "expiresAt"> {
  actorId: string;
  sessionId: string;
}
export const googleSelectionLifetimeMs = 5 * 60 * 1000;
const maxEntries = 100;
const maxTicketChars = 150_000;

function aad(binding: Binding, encryptedGrant: string): string {
  return JSON.stringify([
    "google-integration:selection-ticket:v1",
    binding.workspaceId,
    binding.siteId,
    binding.actorId,
    binding.sessionId,
    binding.provider,
    binding.origin,
    binding.revision,
    createHash("sha256").update(encryptedGrant).digest("base64url"),
  ]);
}
function isEntry(value: unknown): value is Entry {
  return (
    typeof value === "object" &&
    value !== null &&
    "provider" in value &&
    (value.provider === "gsc" || value.provider === "ga4") &&
    "property" in value &&
    typeof value.property === "string" &&
    value.property.length > 0 &&
    value.property.length <= 512 &&
    "label" in value &&
    typeof value.label === "string" &&
    value.label.length <= 150
  );
}

/** Unmounted, server-only ticket. Issue solely from inventory fetched using the exact verified grant. */
export function createGoogleSelectionTicket(keyring: Keyring) {
  return {
    issue(
      binding: Binding,
      encryptedGrant: string,
      entries: readonly Entry[],
      now: number,
    ): string {
      if (
        !Number.isSafeInteger(now) ||
        now < 0 ||
        !Number.isSafeInteger(now + googleSelectionLifetimeMs) ||
        entries.length > maxEntries ||
        entries.some((entry) => !isEntry(entry) || entry.provider !== binding.provider)
      )
        throw new Error("invalid_selection_ticket");
      const ciphertext = keyring.encrypt(
        JSON.stringify({ createdAt: now, expiresAt: now + googleSelectionLifetimeMs, entries }),
        aad(binding, encryptedGrant),
      );
      if (ciphertext.length > maxTicketChars) throw new Error("invalid_selection_ticket");
      return ciphertext;
    },
    open(binding: Binding, encryptedGrant: string, ticket: string, now: number): Inventory {
      try {
        if (!Number.isSafeInteger(now) || ticket.length > maxTicketChars) throw new Error();
        const value: unknown = JSON.parse(
          keyring.decryptToString(ticket, aad(binding, encryptedGrant)),
        );
        if (
          typeof value !== "object" ||
          value === null ||
          !("createdAt" in value) ||
          typeof value.createdAt !== "number" ||
          !("expiresAt" in value) ||
          typeof value.expiresAt !== "number" ||
          !Number.isSafeInteger(value.createdAt) ||
          !Number.isSafeInteger(value.expiresAt) ||
          value.expiresAt !== value.createdAt + googleSelectionLifetimeMs ||
          now < value.createdAt ||
          now >= value.expiresAt ||
          !("entries" in value) ||
          !Array.isArray(value.entries) ||
          value.entries.length > maxEntries ||
          !value.entries.every(isEntry) ||
          value.entries.some((entry) => entry.provider !== binding.provider)
        )
          throw new Error();
        return {
          workspaceId: binding.workspaceId,
          siteId: binding.siteId,
          provider: binding.provider,
          origin: binding.origin,
          revision: binding.revision,
          expiresAt: value.expiresAt,
          entries: value.entries,
        };
      } catch {
        throw new Error("invalid_selection_ticket");
      }
    },
  };
}
