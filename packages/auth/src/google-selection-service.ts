import { randomBytes } from "node:crypto";
import type { Keyring } from "@seo-geo/core/crypto";
import { isFlagEnabled } from "@seo-geo/core/flags";
import type { createGoogleIntegrationContract } from "./google-integration.ts";
import { propertyChoices, selectProperty } from "./google-property-selection.ts";
import { createSelectedGrantCodec } from "./google-selected-grant.ts";
import {
  createGoogleSelectionTicket,
  googleSelectionLifetimeMs,
} from "./google-selection-ticket.ts";

type OAuth = Pick<ReturnType<typeof createGoogleIntegrationContract>, "finish" | "readForProvider">;
type Binding = Parameters<OAuth["finish"]>[0];
type Site = Parameters<typeof propertyChoices>[0];
type Entry = Parameters<typeof propertyChoices>[2][number];
type Grant = Awaited<ReturnType<OAuth["readForProvider"]>>;
type Selection = ReturnType<typeof selectProperty>;
interface Draft {
  encryptedGrant: string;
  ticket: string;
  expiresAt: number;
}
interface Dependencies {
  keyring: Keyring;
  /** For offline fixtures. The default release flags are false. */
  enabled?(provider: Binding["provider"]): boolean;
  now(): number;
  /** Resolve current session, manager access, verified site and revision from trusted server sources. */
  resolveContext(binding: Binding): Promise<{ site: Site; revision: number } | null>;
  oauth: OAuth;
  listProperties(provider: Binding["provider"], grant: Grant): Promise<readonly Entry[]>;
  /** Private server storage, scoped by the full binding. Write a new key without overwriting. */
  drafts: {
    save(handle: string, draft: Draft, binding: Binding): Promise<void>;
    load(handle: string, binding: Binding): Promise<Draft | null>;
  };
  /** Atomic current-role/session, verified-origin and expected-revision write in a tenant transaction. */
  commit(
    selection: Selection,
    expected: number,
    actorId: string,
    ciphertext: string,
    sessionId: string,
    expiresAt: number,
  ): Promise<number | null>;
}

const validHandle = /^[A-Za-z0-9_-]{43}$/;

/** Server-only composition. No router, database adapter or real HTTP transport is supplied here. */
export function createGoogleSelectionService(deps: Dependencies) {
  const codec = createGoogleSelectionTicket(deps.keyring);
  const selectedGrant = createSelectedGrantCodec(deps.keyring);
  const context = async (binding: Binding) => {
    const enabled =
      deps.enabled?.(binding.provider) ??
      isFlagEnabled(binding.provider === "gsc" ? "gscConnect" : "ga4Connect");
    if (!enabled) throw new Error("disabled");
    const current = await deps.resolveContext(binding);
    if (
      !current?.site.verified ||
      current.site.workspaceId !== binding.workspaceId ||
      current.site.siteId !== binding.siteId
    )
      throw new Error("forbidden");
    if (
      !Number.isSafeInteger(current.revision) ||
      current.revision < 0 ||
      current.revision >= Number.MAX_SAFE_INTEGER
    )
      throw new Error("stale_revision");
    const origin = URL.parse(current.site.origin);
    if (
      origin === null ||
      !["http:", "https:"].includes(origin.protocol) ||
      origin.origin !== current.site.origin ||
      origin.port !== ""
    )
      throw new Error("forbidden");
    return { ...binding, origin: current.site.origin, revision: current.revision };
  };
  const sameSiteRevision = (
    before: Awaited<ReturnType<typeof context>>,
    after: Awaited<ReturnType<typeof context>>,
  ) => {
    if (before.origin !== after.origin || before.revision !== after.revision)
      throw new Error("stale_revision");
  };
  const siteFrom = ({
    workspaceId,
    siteId,
    origin,
  }: Awaited<ReturnType<typeof context>>): Site => ({
    workspaceId,
    siteId,
    origin,
    verified: true,
  });
  return {
    async prepare(identity: Binding, callback: Parameters<OAuth["finish"]>[1]) {
      const binding = { ...identity };
      const before = await context(binding);
      const encryptedGrant = await deps.oauth.finish(binding, callback);
      const grant = await deps.oauth.readForProvider(binding, encryptedGrant);
      const entries = await deps.listProperties(binding.provider, grant);
      const current = await context(binding);
      sameSiteRevision(before, current);
      const choices = propertyChoices(siteFrom(current), binding.provider, entries).map(
        ({ provider, property, label }) => ({ provider, property, label }),
      );
      if (choices.length === 0) throw new Error("unavailable_property");
      const now = deps.now();
      const ticket = codec.issue(current, encryptedGrant, choices, now);
      const handle = randomBytes(32).toString("base64url");
      await deps.drafts.save(
        handle,
        { encryptedGrant, ticket, expiresAt: now + googleSelectionLifetimeMs },
        binding,
      );
      return { handle, choices };
    },
    async select(
      identity: Binding,
      input: { handle: string; property: string; confirmedOrigin?: string },
    ) {
      const binding = { ...identity };
      const { handle, property, confirmedOrigin } = input;
      const current = await context(binding);
      if (!validHandle.test(handle)) throw new Error("invalid_selection_ticket");
      const draft = await deps.drafts.load(handle, binding);
      if (!draft) throw new Error("invalid_selection_ticket");
      const inventory = codec.open(current, draft.encryptedGrant, draft.ticket, deps.now());
      const selection = selectProperty(
        siteFrom(current),
        current,
        inventory,
        property,
        deps.now(),
        confirmedOrigin,
      );
      const grant = await deps.oauth.readForProvider(binding, draft.encryptedGrant);
      sameSiteRevision(current, await context(binding));
      const commitTime = deps.now();
      if (!Number.isSafeInteger(commitTime) || commitTime >= inventory.expiresAt)
        throw new Error("invalid_selection_ticket");
      const revision = await deps.commit(
        selection,
        current.revision,
        binding.actorId,
        selectedGrant.seal(selection, grant),
        binding.sessionId,
        inventory.expiresAt,
      );
      if (revision !== selection.revision) throw new Error("stale_revision");
      return { revision };
    },
  };
}
