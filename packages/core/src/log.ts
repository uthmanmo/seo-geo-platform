// Structured logging with redaction (T0.13). One JSON line per event. Anything that looks like a
// credential is replaced before the line is written, so a careless `log.info("x", { user })` cannot
// leak a password, token, cookie or email into logs. No vendor, no network: the sink is a function.

export type LogLevel = "debug" | "info" | "warn" | "error";

export const REDACTED = "[redacted]";

// A key is secret when its lower-cased name contains one of these.
const SECRET_KEY_PARTS = [
  "password",
  "passwd",
  "secret",
  "token",
  "authorization",
  "cookie",
  "api_key",
  "apikey",
  "credential",
  "private_key",
  "privatekey",
  "session",
  "otp",
  "code_verifier",
  "dsn",
  "database_url",
  "databaseurl",
  "connectionstring",
  "email",
  "phone",
  "ip_hash",
  "iphash",
  "cvv",
  "card",
];

const KEY_SEGMENT_ALLOW = new Set(["sessions_count", "session_count"]);

const VALUE_PATTERNS: [RegExp, string][] = [
  [/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, `Bearer ${REDACTED}`],
  [/\b[A-Za-z][A-Za-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]+@/g, `//${REDACTED}@`],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/g, REDACTED],
  [/\b(?:gh[pousr]_|github_pat_|sk-|sk_live_|sk_test_|xox[abp]-)[A-Za-z0-9_-]{10,}/g, REDACTED],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g, REDACTED],
  [/\b[0-9a-f]{40,}\b/gi, REDACTED],
];

const MAX_DEPTH = 6;
const MAX_STRING = 2000;

export function isSecretKey(key: string): boolean {
  const k = key.toLowerCase();
  if (KEY_SEGMENT_ALLOW.has(k)) return false;
  return SECRET_KEY_PARTS.some((part) => k.includes(part));
}

export function redactString(value: string): string {
  let out = value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}...` : value;
  for (const [pattern, replacement] of VALUE_PATTERNS) out = out.replace(pattern, replacement);
  return out;
}

export function redact(value: unknown, depth = 0, seen = new WeakSet<object>()): unknown {
  if (typeof value === "string") return redactString(value);
  if (value === null || typeof value !== "object") {
    return typeof value === "function" || typeof value === "symbol" ? undefined : value;
  }
  if (depth >= MAX_DEPTH) return "[truncated]";
  if (seen.has(value)) return "[circular]";
  seen.add(value);
  if (value instanceof Error) {
    return { name: value.name, message: redactString(value.message) };
  }
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1, seen));
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    out[key] = isSecretKey(key) ? REDACTED : redact(item, depth + 1, seen);
  }
  return out;
}

export type LogSink = (line: string) => void;

export interface Logger {
  debug(message: string, fields?: Record<string, unknown>): void;
  info(message: string, fields?: Record<string, unknown>): void;
  warn(message: string, fields?: Record<string, unknown>): void;
  error(message: string, fields?: Record<string, unknown>): void;
  child(fields: Record<string, unknown>): Logger;
}

const ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

export function createLogger(options: {
  sink: LogSink;
  level?: LogLevel;
  base?: Record<string, unknown>;
  now?: () => Date;
}): Logger {
  const min = ORDER[options.level ?? "info"];
  const now = options.now ?? (() => new Date());
  const base = options.base ?? {};
  const write = (level: LogLevel, message: string, fields?: Record<string, unknown>): void => {
    if (ORDER[level] < min) return;
    const safe = redact({ ...base, ...fields }) as Record<string, unknown>;
    // The fixed fields come last so a caller cannot overwrite the level, time or message.
    options.sink(
      JSON.stringify({ ...safe, level, time: now().toISOString(), msg: redactString(message) }),
    );
  };
  return {
    debug: (m, f) => {
      write("debug", m, f);
    },
    info: (m, f) => {
      write("info", m, f);
    },
    warn: (m, f) => {
      write("warn", m, f);
    },
    error: (m, f) => {
      write("error", m, f);
    },
    child: (fields) => createLogger({ ...options, base: { ...base, ...fields } }),
  };
}
