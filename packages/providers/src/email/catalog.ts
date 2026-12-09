import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { placeholderNames } from "./fill.ts";
import { EmailTemplateError, type Locale } from "./types.ts";

const text = z.string();

const catalogSchema = z.object({
  common: z.object({
    footer: z.object({
      manage: text,
      reason: text,
      unsubscribe: text,
    }),
    greeting: text,
    linkFallback: text,
    signoff: text,
  }),
  verify: z.object({
    subject: text,
    preheader: text,
    body: text,
    button: text,
    footnote: text,
  }),
  reset: z.object({
    subject: text,
    body: text,
    button: text,
    footnote: text,
  }),
  invite: z.object({
    subject: text,
    body: text,
    button: text,
    footnote: text,
  }),
  lockout: z.object({
    subject: text,
    body: text,
    button: text,
  }),
  newSignIn: z.object({
    subject: text,
    body: text,
  }),
  passwordChanged: z.object({
    subject: text,
    body: text,
  }),
  emailChanged: z.object({
    subject: text,
    body: text,
  }),
  signupExisting: z.object({
    subject: text,
    body: text,
  }),
  digest: z.object({
    subject: text,
    glance: text,
    nba: text,
    noData: text,
    quiet: text,
  }),
  aiReport: z.object({
    subject: text,
    noData: text,
    quiet: text,
    recsTitle: text,
    recs: z.object({
      no_data: text,
      not_mentioned_yet: text,
      never_mentioned: text,
      lost_visibility: text,
      declining: text,
      partial_coverage: text,
      improving: text,
      maintain: text,
    }),
  }),
  trialWelcome: z.object({ subject: text }),
  trialMidpoint: z.object({ subject: text }),
  trialEndingSoon: z.object({ subject: text }),
  trialEnded: z.object({ subject: text }),
  trialWinback: z.object({ subject: text }),
});

export type EmailCatalog = z.infer<typeof catalogSchema>;

/**
 * Footnote from the email spec (Part 3 §13.4). It is not in the seed catalog.
 * Arabic still needs native-speaker review.
 */
export const LOCKOUT_FOOTNOTE: Record<Locale, string> = {
  en: "If this was you, just wait and try again.",
  ar: "إن كنت أنت، انتظر قليلاً ثم حاول مجدداً.",
};

let cache: Record<Locale, EmailCatalog> | undefined;

function load(locale: Locale): EmailCatalog {
  const here = dirname(fileURLToPath(import.meta.url));
  const raw: unknown = JSON.parse(readFileSync(join(here, "messages", `${locale}.json`), "utf8"));
  const parsed = catalogSchema.safeParse(raw);
  if (!parsed.success) {
    throw new EmailTemplateError(`email catalog for ${locale} is missing required copy`);
  }
  return parsed.data;
}

export function emailCopy(locale: Locale): EmailCatalog {
  cache ??= { ar: load("ar"), en: load("en") };
  return cache[locale];
}

function walkStrings(value: unknown, path: string, out: Map<string, string>): void {
  if (typeof value === "string") {
    out.set(path, value);
    return;
  }
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value)) {
      walkStrings(child, path === "" ? key : `${path}.${key}`, out);
    }
  }
}

/** Same key paths and the same placeholder names in Arabic and English. */
export function assertEmailCatalogParity(): void {
  const ar: unknown = JSON.parse(
    readFileSync(join(dirname(fileURLToPath(import.meta.url)), "messages", "ar.json"), "utf8"),
  );
  const en: unknown = JSON.parse(
    readFileSync(join(dirname(fileURLToPath(import.meta.url)), "messages", "en.json"), "utf8"),
  );
  const arMap = new Map<string, string>();
  const enMap = new Map<string, string>();
  walkStrings(ar, "", arMap);
  walkStrings(en, "", enMap);
  const arKeys = [...arMap.keys()].sort();
  const enKeys = [...enMap.keys()].sort();
  if (arKeys.join("\n") !== enKeys.join("\n")) {
    throw new EmailTemplateError("email catalog keys differ between ar and en");
  }
  for (const key of arKeys) {
    const arValue = arMap.get(key);
    const enValue = enMap.get(key);
    if (arValue === undefined || enValue === undefined) {
      throw new EmailTemplateError(`email catalog missing ${key}`);
    }
    const left = placeholderNames(arValue).join(",");
    const right = placeholderNames(enValue).join(",");
    if (left !== right) {
      throw new EmailTemplateError(`placeholder mismatch at ${key}`);
    }
  }
}
