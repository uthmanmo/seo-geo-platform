import { describe, expect, it } from "vitest";
import { createAuthConfig, defaultAuthConfig } from "./config.ts";
import { LocalListBreachedChecker, checkPassword, createArgon2Hasher } from "./password.ts";
import { createOAuthRequest, stateMatches } from "./oauth.ts";
import { InMemoryThrottleStore, Throttle } from "./throttle.ts";
import { generateToken, hashToken, keyedHash, looksLikeToken, safeEqual } from "./tokens.ts";

describe("tokens", () => {
  it("are 256 random bits, unique, and url-safe", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 1000; i += 1) {
      const t = generateToken();
      expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(looksLikeToken(t)).toBe(true);
      seen.add(t);
    }
    expect(seen.size).toBe(1000);
  });

  it("hash to a stable 64 hex SHA-256 that differs from the token", () => {
    const t = generateToken();
    expect(hashToken(t)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(t)).toBe(hashToken(t));
    expect(hashToken(t)).not.toContain(t);
    // Known SHA-256 vector for "abc".
    expect(hashToken("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("looksLikeToken rejects junk, wrong length and non-strings", () => {
    for (const bad of [
      "",
      "short",
      "a".repeat(42),
      "a".repeat(44),
      `${"a".repeat(42)}!`,
      " ".repeat(43),
      5,
      null,
      undefined,
      {},
    ]) {
      expect(looksLikeToken(bad)).toBe(false);
    }
  });

  it("safeEqual compares by value and length", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });

  it("keyedHash depends on the key and never contains the input", () => {
    expect(keyedHash("k1", "203.0.113.5")).not.toBe(keyedHash("k2", "203.0.113.5"));
    expect(keyedHash("k1", "203.0.113.5")).not.toContain("203.0.113.5");
  });
});

describe("password hashing (Argon2id via @node-rs/argon2)", () => {
  const fast = { memoryCostKiB: 1024, timeCost: 1, parallelism: 1 };

  it("produces an argon2id PHC string with a random salt and verifies it", async () => {
    const h = createArgon2Hasher(fast);
    const a = await h.hash("correct horse battery staple");
    const b = await h.hash("correct horse battery staple");
    expect(a).toMatch(/^\$argon2id\$v=19\$m=1024,t=1,p=1\$/);
    expect(a).not.toBe(b);
    expect(await h.verify(a, "correct horse battery staple")).toBe(true);
    expect(await h.verify(a, "correct horse battery stapl")).toBe(false);
    expect(await h.verify(a, "")).toBe(false);
  });

  it("treats a malformed stored hash as a failed verification, not an exception", async () => {
    const h = createArgon2Hasher(fast);
    expect(await h.verify("not-a-hash", "x")).toBe(false);
    expect(await h.verify("", "x")).toBe(false);
  });

  it("normalises Unicode so the same Arabic password typed two ways matches", async () => {
    const h = createArgon2Hasher(fast);
    const composed = "كلمةسر\u0623\u0628\u062c\u0062\u0063\u0064\u0065\u0066\u0031\u0032";
    const decomposed = composed.normalize("NFD");
    expect(await h.verify(await h.hash(composed), decomposed)).toBe(true);
  });

  it("detects hashes weaker than the current config", async () => {
    const weak = createArgon2Hasher(fast);
    const strong = createArgon2Hasher({ memoryCostKiB: 2048, timeCost: 2, parallelism: 1 });
    const h = await weak.hash("some password here");
    expect(weak.needsRehash(h)).toBe(false);
    expect(strong.needsRehash(h)).toBe(true);
    expect(strong.needsRehash("$2b$10$bcrypt")).toBe(true);
  });

  it("default parameters are the documented Argon2id set", async () => {
    const h = createArgon2Hasher(defaultAuthConfig.argon2);
    expect(await h.hash("a long enough password")).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  });
});

describe("password policy", () => {
  const cfg = { passwordMinLength: 12, passwordMaxLength: 256 };
  const checker = new LocalListBreachedChecker();
  const check = (pw: string, email = "sara@example.com") =>
    checkPassword(pw, { email }, cfg, checker);

  it("accepts a long unusual password and Arabic text", async () => {
    expect(await check("tangerine-orbit-77-lamp")).toBeNull();
    expect(await check("كلمة سر طويلة جدا ٢٠٢٦")).toBeNull();
  });
  it("rejects short, long, breached and email-containing passwords", async () => {
    expect(await check("short")).toBe("too_short");
    expect(await check("a".repeat(257))).toBe("too_long");
    expect(await check("Password1234")).toBe("breached");
    expect(await check("my-sara-secret-99")).toBe("contains_email");
  });
  it("counts characters, not bytes, for the minimum", async () => {
    expect(await check("ااااااااااا")).toBe("too_short"); // 11 characters
    expect(await check("اااااااااااا")).toBeNull(); // 12 characters, 24 bytes
  });
});

describe("throttle", () => {
  const policy = { maxFailures: 3, windowSeconds: 600, baseLockSeconds: 10, maxLockSeconds: 40 };
  function make() {
    let at = 1_000_000;
    const t = new Throttle(new InMemoryThrottleStore(), policy, () => at);
    return { t, advance: (s: number) => (at += s * 1000) };
  }

  it("locks on the Nth failure, once, with progressive delay up to the cap", async () => {
    const { t, advance } = make();
    expect((await t.recordFailure("k")).blocked).toBe(false);
    expect((await t.recordFailure("k")).blocked).toBe(false);
    const third = await t.recordFailure("k");
    expect(third).toMatchObject({ blocked: true, justLocked: true, retryAfterSeconds: 10 });
    expect((await t.check("k")).blocked).toBe(true);
    advance(11);
    expect((await t.check("k")).blocked).toBe(false);
    const fourth = await t.recordFailure("k");
    expect(fourth).toMatchObject({ blocked: true, justLocked: false, retryAfterSeconds: 20 });
    advance(21);
    expect((await t.recordFailure("k")).retryAfterSeconds).toBe(40);
    advance(41);
    expect((await t.recordFailure("k")).retryAfterSeconds).toBe(40);
  });

  it("forgets old failures after the window and on reset, and keeps keys separate", async () => {
    const { t, advance } = make();
    await t.recordFailure("a");
    await t.recordFailure("a");
    advance(601);
    expect((await t.recordFailure("a")).failures).toBe(1);
    await t.recordFailure("a");
    await t.reset("a");
    expect((await t.recordFailure("a")).failures).toBe(1);
    await t.recordFailure("b");
    expect((await t.check("a")).blocked).toBe(false);
  });
});

describe("config", () => {
  it("rejects nonsense", () => {
    expect(() => createAuthConfig({ sessionIdleSeconds: 0 })).toThrow();
    expect(() =>
      createAuthConfig({ sessionIdleSeconds: 100, sessionAbsoluteSeconds: 50 }),
    ).toThrow();
    expect(() => createAuthConfig({ cookie: { name: "__Host-s", secure: false } })).toThrow();
    expect(() => createAuthConfig({ cookie: { name: "session", secure: false } })).not.toThrow();
  });
});

describe("oauth state and PKCE", () => {
  it("creates unique state and a challenge that matches the verifier", async () => {
    const a = createOAuthRequest();
    const b = createOAuthRequest();
    expect(a.state).not.toBe(b.state);
    const { createHash } = await import("node:crypto");
    expect(createHash("sha256").update(a.codeVerifier).digest("base64url")).toBe(a.codeChallenge);
  });
  it("state must match exactly and never match when missing or empty", () => {
    const { state } = createOAuthRequest();
    expect(stateMatches(state, state)).toBe(true);
    expect(stateMatches(state, `${state}x`)).toBe(false);
    expect(stateMatches(state, undefined)).toBe(false);
    expect(stateMatches(undefined, state)).toBe(false);
    expect(stateMatches("", "")).toBe(false);
  });
});
