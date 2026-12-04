import { createCipheriv, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { CryptoError, createKeyring, keyIdOf, sealWithNonce } from "./index.ts";

const keyA = Buffer.alloc(32, 1).toString("base64");
const keyB = Buffer.alloc(32, 2).toString("base64");
const keyC = Buffer.alloc(32, 3).toString("base64");

function codeOf(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    return error instanceof CryptoError ? error.code : `other:${String(error)}`;
  }
  return "no error";
}

describe("test vectors (NIST GCM spec, test cases 13 and 14: zero key, zero nonce)", () => {
  const zeroKey = Buffer.alloc(32);
  const zeroNonce = Buffer.alloc(12);

  it("matches the published ciphertext and tag for one zero block", () => {
    const sealed = sealWithNonce(zeroKey, zeroNonce, Buffer.alloc(16));
    const body = Buffer.from(sealed.split(":")[4] ?? "", "base64url");
    expect(body.subarray(0, 16).toString("hex")).toBe("cea7403d4d606b6e074ec5d3baf39d18");
    expect(body.subarray(16).toString("hex")).toBe("d0d1c8a799996bf0265b98b5d48ab919");
  });

  it("matches the published tag for an empty message", () => {
    const sealed = sealWithNonce(zeroKey, zeroNonce, Buffer.alloc(0));
    const body = Buffer.from(sealed.split(":")[4] ?? "", "base64url");
    expect(body.toString("hex")).toBe("530f8afbc74536b9a963b4f1c4cb738b");
  });

  it("agrees with a direct node:crypto AES-256-GCM call including AAD", () => {
    const key = randomBytes(32);
    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, nonce);
    cipher.setAAD(Buffer.from("ctx"));
    const expected = Buffer.concat([cipher.update("hello"), cipher.final(), cipher.getAuthTag()]);
    const sealed = sealWithNonce(key, nonce, Buffer.from("hello"), "ctx");
    expect(Buffer.from(sealed.split(":")[4] ?? "", "base64url").equals(expected)).toBe(true);
  });
});

describe("round trip", () => {
  const ring = createKeyring({ current: keyA });

  it("round-trips strings, bytes, empty and non-ASCII (Arabic) text", () => {
    for (const text of ["", "secret", "مفتاح سري ١٢٣", "a".repeat(100_000)]) {
      expect(ring.decryptToString(ring.encrypt(text))).toBe(text);
    }
    const bytes = randomBytes(64);
    expect(ring.decrypt(ring.encrypt(bytes)).equals(bytes)).toBe(true);
  });

  it("uses a fresh nonce: the same plaintext never produces the same ciphertext", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 500; i += 1) seen.add(ring.encrypt("same"));
    expect(seen.size).toBe(500);
  });

  it("format carries the version and key id, and never the plaintext or the key", () => {
    const text = ring.encrypt("plain-visible-marker");
    expect(text.startsWith(`enc:v1:${keyIdOf(Buffer.from(keyA, "base64"))}:`)).toBe(true);
    expect(text).not.toContain("plain-visible-marker");
    expect(text).not.toContain(keyA);
    expect(ring.currentKeyId).toHaveLength(8);
  });
});

describe("associated data", () => {
  const ring = createKeyring({ current: keyA });

  it("decrypts with the same AAD", () => {
    const c = ring.encrypt("token", "gsc_connection:refresh_token:row-1");
    expect(ring.decryptToString(c, "gsc_connection:refresh_token:row-1")).toBe("token");
  });

  it("rejects a ciphertext moved to another context, or decrypted with no AAD", () => {
    const c = ring.encrypt("token", "row-1");
    expect(codeOf(() => ring.decrypt(c, "row-2"))).toBe("auth_failed");
    expect(codeOf(() => ring.decrypt(c))).toBe("auth_failed");
    const plain = ring.encrypt("token");
    expect(codeOf(() => ring.decrypt(plain, "row-1"))).toBe("auth_failed");
  });
});

describe("rotation", () => {
  it("old ciphertext stays readable while the old key is the previous key, then rotates", () => {
    const before = createKeyring({ current: keyA });
    const old = before.encrypt("value", "ctx");
    const after = createKeyring({ current: keyB, previous: keyA });
    expect(after.decryptToString(old, "ctx")).toBe("value");
    expect(after.needsRotation(old)).toBe(true);
    const rotated = after.rotate(old, "ctx");
    expect(after.needsRotation(rotated)).toBe(false);
    expect(after.decryptToString(rotated, "ctx")).toBe("value");
    expect(rotated).not.toBe(old);
  });

  it("once the previous key is dropped, old ciphertext fails with unknown_key (not a crash)", () => {
    const old = createKeyring({ current: keyA }).encrypt("value");
    const dropped = createKeyring({ current: keyB });
    expect(codeOf(() => dropped.decrypt(old))).toBe("unknown_key");
  });

  it("encrypts only with the current key, never the previous", () => {
    const ring = createKeyring({ current: keyB, previous: keyA });
    expect(ring.needsRotation(ring.encrypt("x"))).toBe(false);
  });

  it("rejects identical current and previous keys, and an empty previous means none", () => {
    expect(codeOf(() => createKeyring({ current: keyA, previous: keyA }))).toBe("bad_key");
    expect(() => createKeyring({ current: keyA, previous: "" })).not.toThrow();
  });
});

describe("attacks that must fail", () => {
  const ring = createKeyring({ current: keyA });
  const good = ring.encrypt("sensitive", "ctx");
  const parts = good.split(":");

  function flipLast(b64: string): string {
    const raw = Buffer.from(b64, "base64url");
    raw[raw.length - 1] = (raw[raw.length - 1] ?? 0) ^ 1;
    return raw.toString("base64url");
  }

  it("rejects a flipped ciphertext bit, a flipped tag bit, and a changed nonce", () => {
    const body = parts[4] ?? "";
    const raw = Buffer.from(body, "base64url");
    const flippedCt = Buffer.from(raw);
    flippedCt[0] = (flippedCt[0] ?? 0) ^ 1;
    expect(
      codeOf(() =>
        ring.decrypt([...parts.slice(0, 4), flippedCt.toString("base64url")].join(":"), "ctx"),
      ),
    ).toBe("auth_failed");
    expect(
      codeOf(() => ring.decrypt([...parts.slice(0, 4), flipLast(body)].join(":"), "ctx")),
    ).toBe("auth_failed");
    const nonce = flipLast(parts[3] ?? "");
    expect(codeOf(() => ring.decrypt([...parts.slice(0, 3), nonce, body].join(":"), "ctx"))).toBe(
      "auth_failed",
    );
  });

  it("rejects a ciphertext decrypted under a different key that has the same id", () => {
    // Forge the key id of keyA onto a message sealed with keyC: the tag must still fail.
    const forged = sealWithNonce(
      Buffer.from(keyC, "base64"),
      randomBytes(12),
      Buffer.from("x"),
    ).split(":");
    forged[2] = keyIdOf(Buffer.from(keyA, "base64"));
    expect(codeOf(() => ring.decrypt(forged.join(":")))).toBe("auth_failed");
  });

  it("rejects malformed input with bad_format and never throws a raw error", () => {
    for (const bad of [
      "",
      "plain",
      "enc:v2:00000000:aa:bb",
      "enc:v1:zz:aa:bb",
      "enc:v1:00000000:aa",
      `${good}:extra`,
      "enc:v1:00000000:AA==:BB==",
      "enc:v1:00000000::",
    ]) {
      expect(
        codeOf(() => ring.decrypt(bad)),
        bad,
      ).toBe("bad_format");
    }
    expect(codeOf(() => ring.decrypt(undefined as unknown as string))).toBe("bad_format");
    expect(codeOf(() => ring.encrypt(42 as unknown as string))).toBe("bad_input");
  });

  it("rejects malformed keys", () => {
    for (const bad of [
      "",
      "short",
      "!!!!",
      Buffer.alloc(16).toString("base64"),
      Buffer.alloc(33).toString("base64"),
    ]) {
      expect(
        codeOf(() => createKeyring({ current: bad })),
        bad,
      ).toBe("bad_key");
    }
  });

  it("gives one identical error for wrong key, wrong AAD and tampering (no oracle)", () => {
    const wrongKey = createKeyring({ current: keyA });
    const message = (fn: () => unknown): string => {
      try {
        fn();
      } catch (e) {
        return (e as Error).message;
      }
      return "";
    };
    const m1 = message(() => wrongKey.decrypt(good, "other"));
    const m2 = message(() =>
      wrongKey.decrypt([...parts.slice(0, 4), flipLast(parts[4] ?? "")].join(":"), "ctx"),
    );
    expect(m1).toBe(m2);
    expect(m1).not.toContain("sensitive");
  });
});
