export const PROVIDER_ERROR_CODES = [
  "QUOTA_EXHAUSTED",
  "RATE_LIMITED",
  "AUTH_REVOKED",
  "NOT_ENTITLED",
  "UNSUPPORTED_CAPABILITY",
  "UPSTREAM_ERROR",
  "TOS_BLOCKED",
  "NO_DATA",
  /** No key or the live switch is off: nothing was sent. */
  "NOT_CONFIGURED",
  /** The platform spend cap for real engine calls is reached: nothing was sent. */
  "BUDGET_EXCEEDED",
] as const;
export type ProviderErrorCode = (typeof PROVIDER_ERROR_CODES)[number];

/** NO_DATA is not zero: the UI shows "no data", never a 0. */
export class ProviderError extends Error {
  readonly code: ProviderErrorCode;
  readonly providerId: string | undefined;
  constructor(code: ProviderErrorCode, providerId?: string) {
    // The message is a code and an id only: never upstream text, URLs or keys.
    super(providerId === undefined ? code : `${code} (${providerId})`);
    this.name = "ProviderError";
    this.code = code;
    this.providerId = providerId;
  }
}
