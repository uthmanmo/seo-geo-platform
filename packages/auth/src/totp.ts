// Item 7 (overnight 2026-12-10): TOTP (RFC 6238 over HOTP, RFC 4226) with Node's own crypto. Pure: no
// storage, no clock of its own, no logging. The secret is 20 random bytes shown to the user once as
// base32. Replay protection is the caller's job, using the `counter` that verifyTotp returns (the caller
// stores the last accepted counter and refuses anything at or below it).
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const TOTP_DIGITS = 6;
export const TOTP_PERIOD_SECONDS = 30;
/** Codes from one step before and one step after the current one are accepted (clock drift). */
export const TOTP_WINDOW_STEPS = 1;
export const TOTP_SECRET_BYTES = 20;

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function generateTotpSecret(): Buffer {
  return randomBytes(TOTP_SECRET_BYTES);
}

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32.charAt((value >>> (bits - 5)) & 31);
      bits -= 5;
    }
  }
  if (bits > 0) out += B32.charAt((value << (5 - bits)) & 31);
  return out;
}

/** Strict decode: upper case letters and 2-7 only, no padding, no spaces. Returns null on anything else. */
export function base32Decode(text: string): Buffer | null {
  if (!/^[A-Z2-7]+$/.test(text)) return null;
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of text) {
    value = (value << 5) | B32.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** HOTP value for one counter (RFC 4226 section 5.3). */
export function hotp(secret: Uint8Array, counter: number, digits = TOTP_DIGITS): string {
  if (!Number.isSafeInteger(counter) || counter < 0) throw new RangeError("counter");
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const mac = createHmac("sha1", secret).update(msg).digest();
  const offset = (mac[mac.length - 1] ?? 0) & 0x0f;
  const bin =
    (((mac[offset] ?? 0) & 0x7f) << 24) |
    (((mac[offset + 1] ?? 0) & 0xff) << 16) |
    (((mac[offset + 2] ?? 0) & 0xff) << 8) |
    ((mac[offset + 3] ?? 0) & 0xff);
  return String(bin % 10 ** digits).padStart(digits, "0");
}

export function totpCounter(at: Date, period = TOTP_PERIOD_SECONDS): number {
  return Math.floor(at.getTime() / 1000 / period);
}

export function totp(secret: Uint8Array, at: Date): string {
  return hotp(secret, totpCounter(at));
}

/**
 * Checks a user-typed code. Returns the matching step counter, or null. The format is checked first
 * (exactly 6 ASCII digits), every candidate in the window is compared in constant time, and the loop never
 * stops early, so timing does not say which step matched.
 */
export function verifyTotp(
  secret: Uint8Array,
  code: unknown,
  at: Date,
  windowSteps = TOTP_WINDOW_STEPS,
): number | null {
  if (typeof code !== "string" || !/^[0-9]{6}$/.test(code)) return null;
  const now = totpCounter(at);
  const given = Buffer.from(code);
  let matched: number | null = null;
  for (let step = -windowSteps; step <= windowSteps; step += 1) {
    const counter = now + step;
    if (counter < 0) continue;
    const expected = Buffer.from(hotp(secret, counter));
    if (timingSafeEqual(given, expected) && matched === null) matched = counter;
  }
  return matched;
}

/** The otpauth URI an authenticator app reads from a QR code. Issuer and account are percent-encoded. */
export function otpauthUri(input: { secret: Uint8Array; account: string; issuer: string }): string {
  const label = `${encodeURIComponent(input.issuer)}:${encodeURIComponent(input.account)}`;
  const params = new URLSearchParams({
    secret: base32Encode(input.secret),
    issuer: input.issuer,
    algorithm: "SHA1",
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

/** 10 single-use recovery codes, 10 characters each from an alphabet without look-alikes (~50 bits each). */
export const RECOVERY_CODE_COUNT = 10;
const RC_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const bytes = randomBytes(10);
    let code = "";
    for (const b of bytes) code += RC_ALPHABET.charAt(b & 31);
    codes.push(code);
  }
  return codes;
}

/** Normalizes what a user typed: trims, removes spaces and dashes, upper case. Format check only. */
export function normalizeRecoveryCode(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 40) return null;
  const code = input.replace(/[\s-]/g, "").toUpperCase();
  return /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{10}$/.test(code) ? code : null;
}
