// Auth configuration. Every number here is a configurable default, not a product claim, and none is
// shown to users. All defaults are TO VERIFY against the product owner's security policy and current
// OWASP guidance before production. Override per environment with `createAuthConfig`.

export interface AuthConfig {
  /** Session lives this long after the last activity (sliding). */
  sessionIdleSeconds: number;
  /** Session never lives longer than this from creation (absolute cap). */
  sessionAbsoluteSeconds: number;
  /** Do not write last_seen_at more often than this. */
  sessionTouchIntervalSeconds: number;
  verifyTokenTtlSeconds: number;
  resetTokenTtlSeconds: number;
  passwordMinLength: number;
  passwordMaxLength: number;
  argon2: { memoryCostKiB: number; timeCost: number; parallelism: number };
  throttle: {
    /** Failures inside the window before the key is locked. */
    maxFailures: number;
    windowSeconds: number;
    /** Lock time after the first lock. Doubles with each extra failure, up to maxLockSeconds. */
    baseLockSeconds: number;
    maxLockSeconds: number;
  };
  /** Same limits, per source address hash, for all auth routes. */
  ipThrottle: {
    maxFailures: number;
    windowSeconds: number;
    baseLockSeconds: number;
    maxLockSeconds: number;
  };
  cookie: { name: string; secure: boolean };
}

export const defaultAuthConfig: AuthConfig = {
  sessionIdleSeconds: 7 * 24 * 3600,
  sessionAbsoluteSeconds: 30 * 24 * 3600,
  sessionTouchIntervalSeconds: 60,
  verifyTokenTtlSeconds: 24 * 3600,
  resetTokenTtlSeconds: 3600,
  passwordMinLength: 12, // TO VERIFY (spec section 6 says min length 12)
  passwordMaxLength: 256,
  // OWASP password storage cheat sheet lists m=19456 KiB, t=2, p=1 as a minimum Argon2id set. TO VERIFY.
  argon2: { memoryCostKiB: 19456, timeCost: 2, parallelism: 1 },
  throttle: { maxFailures: 5, windowSeconds: 900, baseLockSeconds: 60, maxLockSeconds: 3600 },
  ipThrottle: { maxFailures: 30, windowSeconds: 900, baseLockSeconds: 60, maxLockSeconds: 3600 },
  cookie: { name: "__Host-session", secure: true },
};

export function createAuthConfig(overrides: Partial<AuthConfig> = {}): AuthConfig {
  const config = { ...defaultAuthConfig, ...overrides };
  if (config.cookie.name.startsWith("__Host-") && !config.cookie.secure) {
    throw new Error(
      "a __Host- cookie must be Secure; use a plain cookie name in insecure development",
    );
  }
  for (const [key, value] of Object.entries(config)) {
    if (typeof value === "number" && (!Number.isFinite(value) || value <= 0)) {
      throw new Error(`auth config ${key} must be a positive number`);
    }
  }
  if (config.sessionAbsoluteSeconds < config.sessionIdleSeconds) {
    throw new Error("sessionAbsoluteSeconds must be at least sessionIdleSeconds");
  }
  return config;
}
