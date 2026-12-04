import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// Field-level encryption helper (spec section 9, T0.4).
// AES-256-GCM with a random 96-bit nonce per message, a key id inside every ciphertext so keys
// can rotate, and optional associated data (AAD) so a ciphertext cannot be moved to another
// field or row. Only node:crypto is used, so there is no new dependency.
//
// Format: enc:v1:<keyId>:<nonce base64url>:<ciphertext+tag base64url>
// Keys are 32 bytes. Key ids are the first 8 hex characters of a SHA-256 of the key with a fixed
// label, so the id is stable and does not reveal the key.

const VERSION = "v1";
const PREFIX = `enc:${VERSION}:`;
const KEY_BYTES = 32;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;

export type CryptoErrorCode =
  "bad_key" | "bad_format" | "unknown_key" | "auth_failed" | "bad_input";

export class CryptoError extends Error {
  readonly code: CryptoErrorCode;
  constructor(code: CryptoErrorCode, message: string) {
    super(message);
    this.name = "CryptoError";
    this.code = code;
  }
}

export interface Keyring {
  /** Encrypts with the current key. `aad` binds the ciphertext to a context such as "table:column:rowId". */
  encrypt(plaintext: string | Uint8Array, aad?: string): string;
  /** Decrypts with the key named in the ciphertext (current or previous). Throws CryptoError. */
  decrypt(ciphertext: string, aad?: string): Buffer;
  decryptToString(ciphertext: string, aad?: string): string;
  /** True when the ciphertext was made with a key other than the current one. */
  needsRotation(ciphertext: string): boolean;
  /** Decrypts then encrypts again under the current key. Same AAD is required. */
  rotate(ciphertext: string, aad?: string): string;
  readonly currentKeyId: string;
}

function decodeKey(value: string, label: string): Buffer {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    throw new CryptoError("bad_key", `${label} must be base64`);
  }
  const key = Buffer.from(value, "base64");
  if (key.length !== KEY_BYTES) {
    throw new CryptoError(
      "bad_key",
      `${label} must be base64 for exactly ${String(KEY_BYTES)} bytes`,
    );
  }
  return key;
}

export function keyIdOf(key: Uint8Array): string {
  return createHash("sha256")
    .update("field-encryption-key-id:")
    .update(key)
    .digest("hex")
    .slice(0, 8);
}

function toBuffer(input: string | Uint8Array): Buffer {
  if (typeof input === "string") return Buffer.from(input, "utf8");
  if (input instanceof Uint8Array) return Buffer.from(input);
  throw new CryptoError("bad_input", "plaintext must be a string or bytes");
}

/** Internal, exported for test vectors only. Production code must call `Keyring.encrypt`. */
export function sealWithNonce(key: Buffer, nonce: Buffer, plaintext: Buffer, aad?: string): string {
  const cipher = createCipheriv("aes-256-gcm", key, nonce, { authTagLength: TAG_BYTES });
  if (aad !== undefined) cipher.setAAD(Buffer.from(aad, "utf8"));
  const body = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);
  return `${PREFIX}${keyIdOf(key)}:${nonce.toString("base64url")}:${body.toString("base64url")}`;
}

interface Parsed {
  keyId: string;
  nonce: Buffer;
  body: Buffer;
}

function parse(ciphertext: string): Parsed {
  if (typeof ciphertext !== "string" || !ciphertext.startsWith(PREFIX)) {
    throw new CryptoError("bad_format", "not a v1 ciphertext");
  }
  const parts = ciphertext.slice(PREFIX.length).split(":");
  if (parts.length !== 3) throw new CryptoError("bad_format", "malformed ciphertext");
  const [keyId, nonceText, bodyText] = parts as [string, string, string];
  if (!/^[0-9a-f]{8}$/.test(keyId)) throw new CryptoError("bad_format", "malformed key id");
  if (!/^[A-Za-z0-9_-]+$/.test(nonceText) || !/^[A-Za-z0-9_-]+$/.test(bodyText)) {
    throw new CryptoError("bad_format", "malformed ciphertext");
  }
  const nonce = Buffer.from(nonceText, "base64url");
  const body = Buffer.from(bodyText, "base64url");
  if (nonce.length !== NONCE_BYTES || body.length < TAG_BYTES) {
    throw new CryptoError("bad_format", "malformed ciphertext");
  }
  return { keyId, nonce, body };
}

export function createKeyring(options: {
  current: string;
  previous?: string | undefined;
}): Keyring {
  const current = decodeKey(options.current, "current key");
  const previous =
    options.previous === undefined || options.previous === ""
      ? undefined
      : decodeKey(options.previous, "previous key");
  const currentId = keyIdOf(current);
  const keys = new Map<string, Buffer>([[currentId, current]]);
  if (previous !== undefined) {
    const previousId = keyIdOf(previous);
    if (previousId === currentId) {
      throw new CryptoError("bad_key", "previous key must differ from the current key");
    }
    keys.set(previousId, previous);
  }

  const decrypt = (ciphertext: string, aad?: string): Buffer => {
    const { keyId, nonce, body } = parse(ciphertext);
    const key = keys.get(keyId);
    if (key === undefined) throw new CryptoError("unknown_key", "ciphertext key is not configured");
    const decipher = createDecipheriv("aes-256-gcm", key, nonce, { authTagLength: TAG_BYTES });
    if (aad !== undefined) decipher.setAAD(Buffer.from(aad, "utf8"));
    decipher.setAuthTag(body.subarray(body.length - TAG_BYTES));
    try {
      return Buffer.concat([
        decipher.update(body.subarray(0, body.length - TAG_BYTES)),
        decipher.final(),
      ]);
    } catch {
      // One message for every failure: wrong key, wrong AAD, or tampering. No oracle.
      throw new CryptoError("auth_failed", "decryption failed");
    }
  };

  const encrypt = (plaintext: string | Uint8Array, aad?: string): string =>
    sealWithNonce(current, randomBytes(NONCE_BYTES), toBuffer(plaintext), aad);

  return {
    currentKeyId: currentId,
    encrypt,
    decrypt,
    decryptToString: (ciphertext, aad) => decrypt(ciphertext, aad).toString("utf8"),
    needsRotation: (ciphertext) => parse(ciphertext).keyId !== currentId,
    rotate: (ciphertext, aad) => encrypt(decrypt(ciphertext, aad), aad),
  };
}
