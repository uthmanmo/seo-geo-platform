import {
  loginBody,
  signupBody,
  type LoginBody,
  type SignupBody,
} from "@seo-geo/core/contracts/auth";

export type AuthScenario = "ok" | "existing" | "invalid" | "locked" | "mfa" | "verify" | "rate";

export interface MockResult {
  status: number;
  code?: string;
  retryAfterSec?: number;
  next?: "app" | "mfa" | "verify";
}

/** Same response for a new address and an existing one, so the UI cannot enumerate accounts. */
export function mockSignup(input: unknown, scenario: AuthScenario = "ok"): MockResult {
  const parsed = signupBody.safeParse(input);
  if (!parsed.success) return { status: 400, code: "validation" };
  if (scenario === "rate") return { status: 429, code: "auth.rate_limited", retryAfterSec: 30 };
  return { status: 202, code: "verification_sent" };
}

export function mockLogin(input: unknown, scenario: AuthScenario = "ok"): MockResult {
  const parsed = loginBody.safeParse(input);
  if (!parsed.success) return { status: 400, code: "validation" };
  if (scenario === "invalid") return { status: 401, code: "auth.invalid" };
  if (scenario === "locked") return { status: 423, code: "auth.locked", retryAfterSec: 900 };
  if (scenario === "mfa") return { status: 200, next: "mfa" };
  if (scenario === "verify") return { status: 200, next: "verify" };
  if (scenario === "rate") return { status: 429, code: "auth.rate_limited", retryAfterSec: 30 };
  return { status: 200, next: "app" };
}

export function sameSignupResponse(a: SignupBody, b: SignupBody): boolean {
  return (
    mockSignup(a, "existing").code === mockSignup(b, "ok").code &&
    mockSignup(a, "existing").status === 202
  );
}

export type { LoginBody, SignupBody };
