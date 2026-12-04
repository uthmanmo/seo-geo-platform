import { z } from "zod";

// Environment validation. The app refuses to boot on missing or malformed values (spec Section 4).
// Error messages list variable names and rules only, never values.

const emptyToUndefined = (v: unknown): unknown =>
  typeof v === "string" && v === "" ? undefined : v;
const optional = <T extends z.ZodType>(s: T) => z.preprocess(emptyToUndefined, s.optional());

const postgresUrl = z
  .url()
  .refine((v) => /^postgres(ql)?:\/\//.test(v), "must be a postgres:// or postgresql:// URL");
const httpUrl = z.url().refine((v) => /^https?:\/\//.test(v), "must be an http:// or https:// URL");
const key32 = z
  .string()
  .refine(
    (v) => /^[A-Za-z0-9+/]+={0,2}$/.test(v) && Buffer.from(v, "base64").length === 32,
    "must be base64 for exactly 32 bytes",
  );

const shape = z.object({
  NODE_ENV: z.preprocess(
    emptyToUndefined,
    z.enum(["development", "test", "production"]).default("development"),
  ),
  DATABASE_URL: postgresUrl,
  DATABASE_URL_DIRECT: optional(postgresUrl),
  APP_URL: httpUrl,
  AUTH_SECRET: z.string().min(32, "must be at least 32 characters"),
  ENCRYPTION_KEY_CURRENT: key32,
  ENCRYPTION_KEY_PREVIOUS: optional(key32),
  EMAIL_PROVIDER: z.preprocess(emptyToUndefined, z.enum(["file"]).default("file")),
  EMAIL_API_KEY: optional(z.string().min(1)),
  EMAIL_FROM: z.email(),
  LOG_LEVEL: z.preprocess(
    emptyToUndefined,
    z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  ),
  GOOGLE_CLIENT_ID: optional(z.string().min(1)),
  GOOGLE_CLIENT_SECRET: optional(z.string().min(1)),
  TURNSTILE_SITE_KEY: optional(z.string().min(1)),
  TURNSTILE_SECRET: optional(z.string().min(1)),
  SENTRY_DSN: optional(httpUrl),
});

const schema = shape.superRefine((v, ctx) => {
  const pairs: [keyof typeof v, keyof typeof v][] = [
    ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
    ["TURNSTILE_SITE_KEY", "TURNSTILE_SECRET"],
  ];
  for (const [a, b] of pairs) {
    if ((v[a] === undefined) !== (v[b] === undefined)) {
      const missing = v[a] === undefined ? a : b;
      ctx.addIssue({
        code: "custom",
        path: [missing],
        message: `required when ${a === missing ? b : a} is set`,
      });
    }
  }
  if (v.NODE_ENV === "production") {
    // .env.example ships an all-zero placeholder key. It must never run in production.
    for (const name of ["ENCRYPTION_KEY_CURRENT", "ENCRYPTION_KEY_PREVIOUS"] as const) {
      const value = v[name];
      if (value !== undefined && Buffer.from(value, "base64").every((b) => b === 0)) {
        ctx.addIssue({
          code: "custom",
          path: [name],
          message: "must not be the all-zero placeholder key in production",
        });
      }
    }
    ctx.addIssue({
      code: "custom",
      path: ["EMAIL_PROVIDER"],
      message: "no production email provider exists yet; the file provider is for development only",
    });
  }
});

export interface Env extends z.infer<typeof schema> {
  DATABASE_URL_DIRECT: string;
  features: { googleOAuth: boolean; turnstile: boolean; sentry: boolean };
}

export interface EnvIssue {
  path: string;
  message: string;
}

export class EnvValidationError extends Error {
  readonly issues: EnvIssue[];
  constructor(issues: EnvIssue[]) {
    super("Invalid environment:\n" + issues.map((i) => `  - ${i.path}: ${i.message}`).join("\n"));
    this.name = "EnvValidationError";
    this.issues = issues;
  }
}

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    throw new EnvValidationError(
      result.error.issues.map((i) => ({
        path: i.path.map(String).join(".") || "(root)",
        message: i.message,
      })),
    );
  }
  const v = result.data;
  return {
    ...v,
    DATABASE_URL_DIRECT: v.DATABASE_URL_DIRECT ?? v.DATABASE_URL,
    features: {
      googleOAuth: v.GOOGLE_CLIENT_ID !== undefined,
      turnstile: v.TURNSTILE_SITE_KEY !== undefined,
      sentry: v.SENTRY_DSN !== undefined,
    },
  };
}

export function loadEnv(): Env {
  return parseEnv(process.env);
}
