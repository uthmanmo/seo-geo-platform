import { hash, verify, type Algorithm } from "@node-rs/argon2";

// Algorithm is an ambient const enum, unusable under verbatimModuleSyntax. 2 is Argon2id (PHC string id "argon2id").
const ARGON2ID = 2 as unknown as Algorithm;
import type { AuthConfig } from "./config.js";

// Password hashing uses @node-rs/argon2 (Argon2id). No hashing code is written here: this file only
// picks parameters and normalises input.

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(passwordHash: string, password: string): Promise<boolean>;
  /** True when the stored hash was made with weaker parameters than the current config. */
  needsRehash(passwordHash: string): boolean;
}

export function createArgon2Hasher(config: AuthConfig["argon2"]): PasswordHasher {
  const options = {
    algorithm: ARGON2ID,
    memoryCost: config.memoryCostKiB,
    timeCost: config.timeCost,
    parallelism: config.parallelism,
  };
  return {
    hash: (password) => hash(password.normalize("NFKC"), options),
    verify: async (passwordHash, password) => {
      try {
        return await verify(passwordHash, password.normalize("NFKC"));
      } catch {
        return false;
      }
    },
    needsRehash: (passwordHash) => {
      const m = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$/.exec(passwordHash);
      if (m === null) return true;
      return (
        Number(m[1]) < config.memoryCostKiB ||
        Number(m[2]) < config.timeCost ||
        Number(m[3]) < config.parallelism
      );
    },
  };
}

export type PasswordProblem = "too_short" | "too_long" | "breached" | "contains_email";

export interface BreachedPasswordChecker {
  isBreached(password: string): Promise<boolean>;
}

/**
 * P0 placeholder: a small local list. The real source (for example a k-anonymity range API or an
 * offline corpus) is TO VERIFY and not chosen. This list is NOT a substitute for one.
 */
export class LocalListBreachedChecker implements BreachedPasswordChecker {
  private readonly set: Set<string>;
  constructor(passwords: readonly string[] = COMMON_PASSWORDS) {
    this.set = new Set(passwords.map((p) => p.normalize("NFKC").toLowerCase()));
  }
  isBreached(password: string): Promise<boolean> {
    return Promise.resolve(this.set.has(password.normalize("NFKC").toLowerCase()));
  }
}

// Passwords long enough to pass a 12 character minimum that appear in public breach lists. Illustrative.
export const COMMON_PASSWORDS: readonly string[] = [
  "password1234",
  "123456789012",
  "qwertyuiop12",
  "iloveyou1234",
  "administrator",
  "welcome12345",
  "letmein12345",
  "passw0rd1234",
  "1q2w3e4r5t6y",
  "password123456",
  "changeme1234",
  "qwerty123456",
];

export async function checkPassword(
  password: string,
  context: { email: string },
  config: Pick<AuthConfig, "passwordMinLength" | "passwordMaxLength">,
  checker: BreachedPasswordChecker,
): Promise<PasswordProblem | null> {
  const length = Array.from(password.normalize("NFKC")).length;
  if (length < config.passwordMinLength) return "too_short";
  if (length > config.passwordMaxLength) return "too_long";
  const local = context.email.split("@")[0]?.toLowerCase() ?? "";
  if (local.length >= 4 && password.toLowerCase().includes(local)) return "contains_email";
  if (await checker.isBreached(password)) return "breached";
  return null;
}
