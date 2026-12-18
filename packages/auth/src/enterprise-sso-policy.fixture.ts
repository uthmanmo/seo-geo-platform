interface Binding {
  workspaceId: string;
  issuer: string;
  revision: number;
  clientId: string;
}
interface ActiveMember {
  workspaceId: string;
  userId: string;
  active: boolean;
  stepUpRequired: boolean;
}
interface IdentityLink {
  workspaceId: string;
  issuer: string;
  subject: string;
  revision: number;
  userId: string;
  active: boolean;
}
interface VerifiedProjection {
  /** This projection stands for claims already verified by an independently reviewed OIDC adapter. */
  issuer: string;
  subject: string;
  clientId: string;
  nonce: string;
}
interface ConsumedState extends Binding {
  nonce: string;
  startedFrom: string;
  expiresAt: number;
}

/** Offline policy illustration. Does not verify a token, consume state, link accounts or issue sessions. */
export function enterpriseSsoFixtureDecision(input: {
  /** Fixture scope from the selected workspace at entry, independent of returned records. */
  expectedWorkspaceId: string;
  state: ConsumedState | null;
  startBinding: string;
  now: number;
  config: (Binding & { enabledInFixture: boolean }) | null;
  identity: VerifiedProjection | null;
  link: IdentityLink | null;
  member: ActiveMember | null;
}) {
  const { expectedWorkspaceId, state, config, identity, link, member, startBinding, now } = input;
  const denied = { status: "denied" } as const;
  if (
    !state ||
    config?.enabledInFixture !== true ||
    !identity ||
    link?.active !== true ||
    member?.active !== true ||
    typeof member.stepUpRequired !== "boolean"
  )
    return denied;
  if (
    !startBinding ||
    !state.nonce ||
    !identity.subject ||
    !expectedWorkspaceId ||
    config.workspaceId !== expectedWorkspaceId ||
    !config.issuer ||
    !config.clientId ||
    !member.userId ||
    !Number.isSafeInteger(now) ||
    !Number.isSafeInteger(state.expiresAt) ||
    state.expiresAt <= now ||
    !Number.isSafeInteger(config.revision) ||
    config.revision < 1 ||
    state.startedFrom !== startBinding ||
    state.workspaceId !== config.workspaceId ||
    state.issuer !== config.issuer ||
    state.clientId !== config.clientId ||
    state.revision !== config.revision ||
    identity.issuer !== config.issuer ||
    identity.clientId !== config.clientId ||
    identity.nonce !== state.nonce ||
    link.workspaceId !== config.workspaceId ||
    link.issuer !== config.issuer ||
    link.subject !== identity.subject ||
    link.revision !== config.revision ||
    member.workspaceId !== config.workspaceId ||
    member.userId !== link.userId
  )
    return denied;
  return {
    status: member.stepUpRequired ? "step_up_required" : "eligible_fixture",
    workspaceId: member.workspaceId,
    userId: member.userId,
  } as const;
}
