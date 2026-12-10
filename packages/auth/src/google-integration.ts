import { createHash } from "node:crypto";
import type { Keyring } from "@seo-geo/core/crypto";
import { isFlagEnabled } from "@seo-geo/core/flags";
import { createOAuthRequest } from "./oauth.ts";

const scopeByProvider = {
  gsc: "https://www.googleapis.com/auth/webmasters.readonly",
  ga4: "https://www.googleapis.com/auth/analytics.readonly",
} as const;
const stateTtlMs = 5 * 60 * 1000;

type Provider = keyof typeof scopeByProvider;
interface TokenBundle {
  accessToken: string;
  refreshToken: string;
}
interface Binding {
  workspaceId: string;
  siteId: string;
  actorId: string;
  sessionId: string;
  provider: Provider;
}
export interface PendingConnection {
  /** Digest of the state seen by the browser. */
  state: string;
  binding: Binding;
  expiresAt: number;
  sealedVerifier: string;
}
interface Dependencies {
  keyring: Keyring;
  /** Overrides the disabled flags for offline fixtures only. */
  enabled?(provider: Provider): boolean;
  authorize(binding: Binding): Promise<boolean>;
  redirectUri: string;
  now(): number;
  store: {
    save(pending: PendingConnection): Promise<void>;
    /** Atomically consume only an unexpired row matching all binding fields. */
    consume(state: string, expected: Binding, now: number): Promise<PendingConnection | null>;
  };
  provider: {
    exchange(input: {
      provider: Provider;
      code: string;
      codeVerifier: string;
      redirectUri: string;
    }): Promise<TokenBundle & { scopes: readonly string[] }>;
  };
}

const digest = (state: string) => createHash("sha256").update(state).digest("base64url");
const bindingKey = (b: Binding) =>
  JSON.stringify([b.workspaceId, b.siteId, b.actorId, b.sessionId, b.provider]);
const tokenAad = (b: Binding) =>
  JSON.stringify(["google-integration:token:v1", b.workspaceId, b.siteId, b.provider]);
const verifierAad = (b: Binding, state: string) =>
  JSON.stringify(["google-integration:verifier:v1", bindingKey(b), state]);
const opaqueState = /^[A-Za-z0-9_-]{43}$/;

/** Unmounted server contract. No Google HTTP adapter, real credentials, session changes, or routes. */
export function createGoogleIntegrationContract(deps: Dependencies) {
  const redirect = new URL(deps.redirectUri);
  if (
    redirect.protocol !== "https:" ||
    redirect.username !== "" ||
    redirect.password !== "" ||
    redirect.hash !== "" ||
    redirect.search !== ""
  ) {
    throw new Error("invalid_redirect_uri");
  }
  const check = async (b: Binding) => {
    const enabled =
      deps.enabled?.(b.provider) ??
      isFlagEnabled(b.provider === "gsc" ? "gscConnect" : "ga4Connect");
    if (!enabled) throw new Error("disabled");
    if (!(await deps.authorize(b))) throw new Error("forbidden");
  };
  return {
    async begin(binding: Binding) {
      await check(binding);
      const oauth = createOAuthRequest();
      const state = digest(oauth.state);
      await deps.store.save({
        state,
        binding: { ...binding },
        expiresAt: deps.now() + stateTtlMs,
        sealedVerifier: deps.keyring.encrypt(oauth.codeVerifier, verifierAad(binding, state)),
      });
      return {
        state: oauth.state,
        codeChallenge: oauth.codeChallenge,
        redirectUri: deps.redirectUri,
        scope: scopeByProvider[binding.provider],
      };
    },
    /** Returns ciphertext to the server, not a connected property or an HTTP response. */
    async finish(binding: Binding, callback: { state: string; code: string }) {
      await check(binding);
      if (
        !opaqueState.test(callback.state) ||
        callback.code.length === 0 ||
        callback.code.length > 4096
      )
        throw new Error("invalid_callback");
      const state = digest(callback.state);
      const now = deps.now();
      const pending = await deps.store.consume(state, binding, now);
      if (
        pending?.state !== state ||
        pending.expiresAt <= deps.now() ||
        bindingKey(pending.binding) !== bindingKey(binding)
      )
        throw new Error("invalid_state");
      const codeVerifier = deps.keyring.decryptToString(
        pending.sealedVerifier,
        verifierAad(binding, state),
      );
      const grant = await deps.provider.exchange({
        provider: binding.provider,
        code: callback.code,
        codeVerifier,
        redirectUri: deps.redirectUri,
      });
      await check(binding);
      if (
        grant.scopes.length !== 1 ||
        grant.scopes[0] !== scopeByProvider[binding.provider] ||
        grant.accessToken.length === 0 ||
        grant.refreshToken.length === 0
      )
        throw new Error("invalid_grant");
      return deps.keyring.encrypt(
        JSON.stringify({ accessToken: grant.accessToken, refreshToken: grant.refreshToken }),
        tokenAad(binding),
      );
    },
    /** Server-only provider operation; expose no decrypt or token endpoint to the browser. */
    async readForProvider(binding: Binding, ciphertext: string): Promise<TokenBundle> {
      await check(binding);
      const parsed: unknown = JSON.parse(
        deps.keyring.decryptToString(ciphertext, tokenAad(binding)),
      );
      if (
        typeof parsed !== "object" ||
        parsed === null ||
        !("accessToken" in parsed) ||
        !("refreshToken" in parsed) ||
        typeof parsed.accessToken !== "string" ||
        typeof parsed.refreshToken !== "string"
      )
        throw new Error("invalid_grant");
      return { accessToken: parsed.accessToken, refreshToken: parsed.refreshToken };
    },
  };
}
