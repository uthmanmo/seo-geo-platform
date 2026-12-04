export { TenantError, type TenantErrorCode } from "./errors.ts";
export { createProviderInviteMailer, type InviteMail, type InviteMailer } from "./mailer.ts";
export {
  INVITABLE_ROLES,
  ROLES,
  hasRole,
  isInvitableRole,
  isRole,
  type InvitableRole,
  type Role,
} from "./roles.ts";
export {
  WorkspaceService,
  defaultTenancyConfig,
  type InviteSummary,
  type MemberSummary,
  type NamedMemberSummary,
  type TenancyConfig,
  type TenancyDeps,
  type WorkspaceSummary,
} from "./service.ts";
export {
  isUuid,
  requireMember,
  withMember,
  withSystemWorkspace,
  withTransaction,
  withUser,
} from "./tenant.ts";
