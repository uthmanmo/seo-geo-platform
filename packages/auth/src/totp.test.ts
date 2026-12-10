import { describe, expect, it } from "vitest";
import {
  base32Decode,
  base32Encode,
  generateRecoveryCodes,
  generateTotpSecret,
  hotp,
  normalizeRecoveryCode,
  otpauthUri,
  totp,
  totpCounter,
  verifyTotp,
} from "./totp.ts";

// RFC 4226 appendix D: secret "12345678901234567890", counters 0..9.
const RFC_SECRET = Buffer.from("12345678901234567890");
const RFC4226 = [
  "755224",
  "287082",
  "359152",
  "969429",
  "338314",
  "254676",
  "287922",
  "162583",
  "399871",
  "520489",
];

describe("hotp / totp known answers", () => {
  it("matches the RFC 4226 test vectors", () => {
    RFC4226.forEach((expected, counter) => {
      expect(hotp(RFC_SECRET, counter)).toBe(expected);
    });
  });
  it("matches RFC 6238 (SHA-1, last 6 digits of the 8 digit vectors)", () => {
    // RFC 6238 appendix B, SHA-1: 59 -> 94287082, 1111111109 -> 07081804, 1234567890 -> 89005924
    expect(totp(RFC_SECRET, new Date(59_000))).toBe("287082");
    expect(totp(RFC_SECRET, new Date(1_111_111_109_000))).toBe("081804");
    expect(totp(RFC_SECRET, new Date(1_234_567_890_000))).toBe("005924");
  });
  it("refuses a bad counter", () => {
    expect(() => hotp(RFC_SECRET, -1)).toThrow(RangeError);
    expect(() => hotp(RFC_SECRET, 1.5)).toThrow(RangeError);
    expect(() => hotp(RFC_SECRET, Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
  });
});

describe("verifyTotp (negative cases)", () => {
  const at = new Date(1_700_000_000_000);
  const counter = totpCounter(at);
  const code = (c: number) => hotp(RFC_SECRET, c);

  it("accepts the current code and returns its counter", () => {
    expect(verifyTotp(RFC_SECRET, code(counter), at)).toBe(counter);
  });
  it("accepts one step of drift each way and returns that step's counter", () => {
    expect(verifyTotp(RFC_SECRET, code(counter - 1), at)).toBe(counter - 1);
    expect(verifyTotp(RFC_SECRET, code(counter + 1), at)).toBe(counter + 1);
  });
  it("rejects a wrong code", () => {
    const wrong = code(counter) === "000000" ? "000001" : "000000";
    expect(verifyTotp(RFC_SECRET, wrong, at)).toBeNull();
  });
  it("rejects an expired code (two or more steps old) and a far-future one", () => {
    expect(verifyTotp(RFC_SECRET, code(counter - 2), at)).toBeNull();
    expect(verifyTotp(RFC_SECRET, code(counter - 10), at)).toBeNull();
    expect(verifyTotp(RFC_SECRET, code(counter + 2), at)).toBeNull();
  });
  it("rejects the right code made with another secret", () => {
    const other = Buffer.from("another secret value");
    expect(verifyTotp(RFC_SECRET, hotp(other, counter), at)).toBeNull();
  });
  it("rejects anything that is not exactly six ASCII digits", () => {
    const good = code(counter);
    for (const bad of [
      "",
      " ",
      `${good} `,
      ` ${good}`,
      `${good}0`,
      good.slice(1),
      `${good.slice(0, 3)} ${good.slice(3)}`,
      "abcdef",
      "١٢٣٤٥٦", // Arabic-Indic digits
      "12345e",
      "+12345",
      "-12345",
      null,
      undefined,
      123456,
      { toString: () => good },
      [good],
    ]) {
      expect(verifyTotp(RFC_SECRET, bad, at), String(bad)).toBeNull();
    }
  });
  it("near the epoch it does not look at negative counters", () => {
    expect(verifyTotp(RFC_SECRET, "000000", new Date(0))).toBeNull();
  });
});

describe("base32 and otpauth", () => {
  it("round-trips and matches the RFC 4648 vectors", () => {
    expect(base32Encode(Buffer.from("foobar"))).toBe("MZXW6YTBOI");
    expect(base32Decode("MZXW6YTBOI")?.toString()).toBe("foobar");
    const secret = generateTotpSecret();
    expect(secret).toHaveLength(20);
    expect(base32Decode(base32Encode(secret))?.equals(secret)).toBe(true);
  });
  it("decode refuses lower case, padding, spaces, digits 0 1 8 9 and empty", () => {
    for (const bad of ["mzxw6", "MZXW6===", "MZXW 6YTB", "MZXW1", "MZXW0", "MZXW8", "MZXW9", ""]) {
      expect(base32Decode(bad), bad).toBeNull();
    }
  });
  it("secrets differ between calls", () => {
    expect(generateTotpSecret().equals(generateTotpSecret())).toBe(false);
  });
  it("builds an otpauth URI with the issuer and account encoded", () => {
    const uri = otpauthUri({
      secret: RFC_SECRET,
      account: "a+b@example.com",
      issuer: "Rasad Test",
    });
    expect(uri.startsWith("otpauth://totp/Rasad%20Test:a%2Bb%40example.com?")).toBe(true);
    expect(uri).toContain("secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(uri).toContain("digits=6");
    expect(uri).toContain("period=30");
  });
});

describe("recovery codes", () => {
  it("makes ten distinct 10-character codes from the safe alphabet", () => {
    const codes = generateRecoveryCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const c of codes) expect(c).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{10}$/);
  });
  it("normalizes spaces, dashes and case, and refuses everything else", () => {
    expect(normalizeRecoveryCode("abcde-fghjk")).toBe("ABCDEFGHJK");
    expect(normalizeRecoveryCode(" ABCDE FGHJK ")).toBe("ABCDEFGHJK");
    for (const bad of [
      "",
      "ABCDEFGHJ",
      "ABCDEFGHJKL",
      "ABCDEFGHI0",
      "ABCDEFGHJO",
      null,
      5,
      "x".repeat(50),
    ]) {
      expect(normalizeRecoveryCode(bad), String(bad)).toBeNull();
    }
  });
});
