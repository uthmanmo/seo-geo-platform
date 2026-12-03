import { describe, expect, it } from "vitest";
import { EnvValidationError, parseEnv } from "./env.js";

const KEY = Buffer.alloc(32, 7).toString("base64");
const valid = {
  DATABASE_URL: "postgres://app:pw@127.0.0.1:5432/app",
  APP_URL: "http://localhost:3000",
  AUTH_SECRET: "x".repeat(40),
  ENCRYPTION_KEY_CURRENT: KEY,
  EMAIL_FROM: "noreply@example.com",
};

describe("parseEnv", () => {
  it("accepts a minimal valid environment and applies defaults", () => {
    const env = parseEnv(valid);
    expect(env.NODE_ENV).toBe("development");
    expect(env.LOG_LEVEL).toBe("info");
    expect(env.EMAIL_PROVIDER).toBe("file");
    expect(env.DATABASE_URL_DIRECT).toBe(valid.DATABASE_URL);
    expect(env.features).toEqual({ googleOAuth: false, turnstile: false, sentry: false });
  });

  it("refuses to boot when required variables are missing", () => {
    expect(() => parseEnv({})).toThrow(EnvValidationError);
    try {
      parseEnv({});
    } catch (e) {
      const names = (e as EnvValidationError).issues.map((i) => i.path);
      expect(names).toEqual(
        expect.arrayContaining([
          "DATABASE_URL",
          "APP_URL",
          "AUTH_SECRET",
          "ENCRYPTION_KEY_CURRENT",
          "EMAIL_FROM",
        ]),
      );
    }
  });

  it("rejects malformed values", () => {
    expect(() => parseEnv({ ...valid, DATABASE_URL: "not a url" })).toThrow(EnvValidationError);
    expect(() => parseEnv({ ...valid, DATABASE_URL: "mysql://u:p@h/db" })).toThrow(
      EnvValidationError,
    );
    expect(() => parseEnv({ ...valid, APP_URL: "ftp://example.com" })).toThrow(EnvValidationError);
    expect(() => parseEnv({ ...valid, AUTH_SECRET: "short" })).toThrow(EnvValidationError);
    expect(() => parseEnv({ ...valid, ENCRYPTION_KEY_CURRENT: "aGVsbG8=" })).toThrow(
      EnvValidationError,
    );
    expect(() => parseEnv({ ...valid, LOG_LEVEL: "loud" })).toThrow(EnvValidationError);
    expect(() => parseEnv({ ...valid, EMAIL_FROM: "nope" })).toThrow(EnvValidationError);
  });

  it("treats empty strings as unset", () => {
    const env = parseEnv({
      ...valid,
      SENTRY_DSN: "",
      GOOGLE_CLIENT_ID: "",
      GOOGLE_CLIENT_SECRET: "",
    });
    expect(env.features.sentry).toBe(false);
    expect(env.features.googleOAuth).toBe(false);
  });

  it("enables optional integrations only when their variables are present", () => {
    const env = parseEnv({
      ...valid,
      GOOGLE_CLIENT_ID: "gid",
      GOOGLE_CLIENT_SECRET: "gsecret",
      TURNSTILE_SITE_KEY: "site",
      TURNSTILE_SECRET: "tsecret",
      SENTRY_DSN: "https://public@o0.ingest.example.com/1",
    });
    expect(env.features).toEqual({ googleOAuth: true, turnstile: true, sentry: true });
  });

  it("requires paired variables to be set together", () => {
    expect(() => parseEnv({ ...valid, GOOGLE_CLIENT_ID: "gid" })).toThrow(EnvValidationError);
    expect(() => parseEnv({ ...valid, TURNSTILE_SECRET: "tsecret" })).toThrow(EnvValidationError);
  });

  it("refuses the file email provider in production", () => {
    expect(() => parseEnv({ ...valid, NODE_ENV: "production" })).toThrow(EnvValidationError);
  });

  it("never puts values in the error message", () => {
    const secret = "super-secret-value-that-must-not-leak"; // secret-scan:allow fake test fixture
    try {
      parseEnv({ ...valid, DATABASE_URL: secret, AUTH_SECRET: "short-" + secret.slice(0, 3) });
      expect.unreachable("should have thrown");
    } catch (e) {
      const err = e as EnvValidationError;
      expect(err.message).not.toContain(secret);
      expect(JSON.stringify(err.issues)).not.toContain(secret);
      expect(err.message).toContain("DATABASE_URL");
    }
  });
});

describe("all-zero placeholder encryption key", () => {
  const zero = Buffer.alloc(32).toString("base64");
  const issuesOf = (source: Record<string, string>): string[] => {
    try {
      parseEnv(source);
    } catch (e) {
      return (e as EnvValidationError).issues.map((i) => i.path);
    }
    return [];
  };

  it("is still accepted outside production (the .env.example placeholder works in development and test)", () => {
    expect(() => parseEnv({ ...valid, ENCRYPTION_KEY_CURRENT: zero })).not.toThrow();
    expect(() =>
      parseEnv({ ...valid, NODE_ENV: "test", ENCRYPTION_KEY_CURRENT: zero }),
    ).not.toThrow();
  });

  it("is rejected as the current key in production, with the variable name and no value in the message", () => {
    const paths = issuesOf({ ...valid, NODE_ENV: "production", ENCRYPTION_KEY_CURRENT: zero });
    expect(paths).toContain("ENCRYPTION_KEY_CURRENT");
    try {
      parseEnv({ ...valid, NODE_ENV: "production", ENCRYPTION_KEY_CURRENT: zero });
    } catch (e) {
      expect((e as Error).message).not.toContain(zero);
    }
  });

  it("is rejected as the previous key in production", () => {
    const paths = issuesOf({ ...valid, NODE_ENV: "production", ENCRYPTION_KEY_PREVIOUS: zero });
    expect(paths).toContain("ENCRYPTION_KEY_PREVIOUS");
    expect(paths).not.toContain("ENCRYPTION_KEY_CURRENT");
  });

  it("does not flag a non-zero key (a key with a single non-zero byte is not the placeholder)", () => {
    const almost = Buffer.alloc(32);
    almost[31] = 1;
    const paths = issuesOf({
      ...valid,
      NODE_ENV: "production",
      ENCRYPTION_KEY_CURRENT: almost.toString("base64"),
    });
    expect(paths).not.toContain("ENCRYPTION_KEY_CURRENT");
  });
});
