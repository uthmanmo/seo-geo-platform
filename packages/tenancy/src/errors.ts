export type TenantErrorCode =
  | "forbidden"
  | "validation"
  | "slug_taken"
  | "last_owner"
  | "already_member"
  | "too_many_invites"
  | "invalid_invite"
  | "email_not_verified";

/**
 * One error type for everything a caller can see. "forbidden" is used for a missing workspace,
 * a non-member and a too-low role alike, so the answer never says which workspaces exist.
 */
export class TenantError extends Error {
  readonly code: TenantErrorCode;
  readonly field?: string;
  constructor(code: TenantErrorCode, field?: string) {
    super(code);
    this.name = "TenantError";
    this.code = code;
    if (field !== undefined) this.field = field;
  }
}
