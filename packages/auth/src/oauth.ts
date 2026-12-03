import { createHash, randomBytes } from "node:crypto";
import { safeEqual } from "./tokens.js";

// OAuth building blocks. The real Google exchange needs client credentials, which this project
// does not have (no sign-ups in P0), so it is NOT implemented: UNVERIFIED. The provider is an
// interface; tests use a fake identity provider. The state and PKCE helpers below are real.

export interface OAuthProfile {
  provider: string;
  /** Stable provider user id ("sub"). Never the email. */
  providerAccountId: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
}

export interface OAuthProvider {
  readonly id: string;
  authorizationUrl(input: { state: string; codeChallenge: string; redirectUri: string }): string;
  /** Exchanges the code and returns the verified profile, or throws. */
  exchange(input: {
    code: string;
    codeVerifier: string;
    redirectUri: string;
  }): Promise<OAuthProfile>;
}

export interface OAuthRequest {
  state: string;
  codeVerifier: string;
  codeChallenge: string;
}

export function createOAuthRequest(): OAuthRequest {
  const state = randomBytes(32).toString("base64url");
  const codeVerifier = randomBytes(48).toString("base64url");
  const codeChallenge = createHash("sha256").update(codeVerifier).digest("base64url");
  return { state, codeVerifier, codeChallenge };
}

/** The state returned by the provider must equal the one stored in the user's short-lived cookie. */
export function stateMatches(expected: string | undefined, received: string | undefined): boolean {
  if (expected === undefined || received === undefined || expected === "" || received === "")
    return false;
  return safeEqual(expected, received);
}
