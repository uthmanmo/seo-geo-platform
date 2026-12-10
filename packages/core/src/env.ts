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
  // Vercel sets this on its deployments. A preview build has NODE_ENV=production but is not the
  // production site: it may use the file email provider so it boots without an SMTP account.
  VERCEL_ENV: optional(z.enum(["production", "preview", "development"])),
  DATABASE_URL: postgresUrl,
  DATABASE_URL_DIRECT: optional(postgresUrl),
  APP_URL: httpUrl,
  AUTH_SECRET: z.string().min(32, "must be at least 32 characters"),
  ENCRYPTION_KEY_CURRENT: key32,
  ENCRYPTION_KEY_PREVIOUS: optional(key32),
  EMAIL_PROVIDER: z.preprocess(emptyToUndefined, z.enum(["file", "smtp"]).default("file")),
  EMAIL_API_KEY: optional(z.string().min(1)),
  // SMTP settings, used only when EMAIL_PROVIDER=smtp. The password is a secret: never log it.
  EMAIL_SMTP_HOST: optional(z.string().min(1)),
  EMAIL_SMTP_PORT: optional(z.coerce.number().int().min(1).max(65535)),
  EMAIL_SMTP_SECURITY: optional(z.enum(["tls", "starttls", "none"])),
  EMAIL_SMTP_USER: optional(z.string().min(1)),
  EMAIL_SMTP_PASSWORD: optional(z.string().min(1)),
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
  if (v.EMAIL_PROVIDER === "smtp") {
    for (const name of ["EMAIL_SMTP_HOST", "EMAIL_SMTP_PORT", "EMAIL_SMTP_SECURITY"] as const) {
      if (v[name] === undefined) {
        ctx.addIssue({
          code: "custom",
          path: [name],
          message: "required when EMAIL_PROVIDER=smtp",
        });
      }
    }
    if ((v.EMAIL_SMTP_USER === undefined) !== (v.EMAIL_SMTP_PASSWORD === undefined)) {
      ctx.addIssue({
        code: "custom",
        path: [v.EMAIL_SMTP_USER === undefined ? "EMAIL_SMTP_USER" : "EMAIL_SMTP_PASSWORD"],
        message: "EMAIL_SMTP_USER and EMAIL_SMTP_PASSWORD must be set together",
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
    if (v.EMAIL_PROVIDER !== "smtp" && v.VERCEL_ENV !== "preview") {
      ctx.addIssue({
        code: "custom",
        path: ["EMAIL_PROVIDER"],
        message:
          "production needs a real email provider: set EMAIL_PROVIDER=smtp and the EMAIL_SMTP_* variables (the file provider is for development only)",
      });
    }
    if (v.EMAIL_SMTP_SECURITY === "none") {
      ctx.addIssue({
        code: "custom",
        path: ["EMAIL_SMTP_SECURITY"],
        message: "plaintext SMTP is not allowed in production (use tls or starttls)",
      });
    }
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
