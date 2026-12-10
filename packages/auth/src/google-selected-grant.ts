import type { Keyring } from "@seo-geo/core/crypto";
import type { selectProperty } from "./google-property-selection.ts";

type Selection = ReturnType<typeof selectProperty>;
interface Grant {
  accessToken: string;
  refreshToken: string;
}

function context(selection: Selection): string {
  if (
    selection.status !== "connected" ||
    !Number.isSafeInteger(selection.revision) ||
    selection.revision < 1
  )
    throw new Error("selected_grant_unavailable");
  return JSON.stringify([
    "google-integration:selected-grant:v1",
    selection.workspaceId,
    selection.siteId,
    selection.provider,
    selection.property,
    selection.origin,
    selection.hostFilter,
    selection.revision,
  ]);
}

function decode(value: unknown): Grant {
  if (
    typeof value !== "object" ||
    value === null ||
    !("accessToken" in value) ||
    !("refreshToken" in value) ||
    typeof value.accessToken !== "string" ||
    typeof value.refreshToken !== "string" ||
    value.accessToken.length === 0 ||
    value.refreshToken.length === 0
  )
    throw new Error("selected_grant_unavailable");
  return { accessToken: value.accessToken, refreshToken: value.refreshToken };
}

/** Server-only helper. Caller must verify role, current row, grant origin and release flag first. */
export function createSelectedGrantCodec(keyring: Keyring) {
  return {
    seal(selection: Selection, grant: Grant): string {
      return keyring.encrypt(JSON.stringify(decode(grant)), context(selection));
    },
    open(selection: Selection, sealed: string): Grant {
      try {
        const value: unknown = JSON.parse(keyring.decryptToString(sealed, context(selection)));
        return decode(value);
      } catch {
        throw new Error("selected_grant_unavailable");
      }
    },
  };
}
