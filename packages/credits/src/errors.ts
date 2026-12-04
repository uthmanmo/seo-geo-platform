export type LedgerErrorCode =
  | "invalid_amount"
  | "invalid_key"
  | "invalid_expiry"
  | "insufficient_credits"
  | "idempotency_conflict"
  | "reservation_not_found"
  | "reservation_not_held"
  | "not_expired"
  | "reservation_not_committed"
  | "refund_exceeds_charge"
  | "reason_required";

export class LedgerError extends Error {
  readonly code: LedgerErrorCode;
  constructor(code: LedgerErrorCode) {
    super(code);
    this.name = "LedgerError";
    this.code = code;
  }
}
