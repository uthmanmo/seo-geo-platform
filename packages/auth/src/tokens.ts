import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Opaque tokens: 256 random bits, handed to the user once, stored only as SHA-256. A fast hash is
// right here because the input is already high-entropy random (unlike passwords).

export const TOKEN_BYTES = 32;

export function generateToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** Cheap shape check before hashing, so junk input never reaches the database. */
export function looksLikeToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Keyed hash for values that must not be stored raw (client IP). Not reversible without the key. */
export function keyedHash(key: string, value: string): string {
  return createHmac("sha256", key).update(value, "utf8").digest("hex");
}
