export { TenantError, type TenantErrorCode } from "./errors.js";
export { createProviderInviteMailer, type InviteMail, type InviteMailer } from "./mailer.js";
export {
  INVITABLE_ROLES,
  ROLES,
  hasRole,
  isInvitableRole,
  isRole,
  type InvitableRole,
  type Role,
} from "./roles.js";
export {
  WorkspaceService,
  defaultTenancyConfig,
  type InviteSummary,
  type MemberSummary,
  type TenancyConfig,
  type TenancyDeps,
  type WorkspaceSummary,
} from "./service.js";
export {
  isUuid,
  requireMember,
  withMember,
  withSystemWorkspace,
  withTransaction,
  withUser,
} from "./tenant.js";
