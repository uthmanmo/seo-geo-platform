const PII = new Set([
  "email",
  "ip",
  "name",
  "phone",
  "address",
  "userAgent",
  "cookie",
  "token",
  "password",
]);

export const TRIAL_EVENTS = {
  trial_lp_viewed: ["variant", "goal"],
  trial_cta_clicked: ["position"],
  signup_submitted: ["trial"],
  verify_succeeded: [],
  trial_started: [],
  onboarding_completed: [],
  first_insight_shown: ["type", "duration_bucket"],
  gsc_connected: [],
  byok_key_added: [],
  trial_limit_hit: ["limit"],
  upgrade_prompt_shown: ["context"],
  upgrade_clicked: [],
  checkout_started: [],
  subscription_activated: [],
  trial_ended: ["converted"],
} as const;

export type TrialEventName = keyof typeof TRIAL_EVENTS;
export type TrialProperty = string | number | boolean;

export interface TrialEvent {
  name: TrialEventName;
  properties: Readonly<Record<string, TrialProperty>>;
}

export class TrialEventError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TrialEventError";
  }
}

function isName(value: string): value is TrialEventName {
  return Object.prototype.hasOwnProperty.call(TRIAL_EVENTS, value);
}

/** Accepts a funnel event only when every property is on the allowlist and none is personal data. */
export function parseTrialEvent(
  name: string,
  properties: Readonly<Record<string, unknown>>,
): TrialEvent {
  if (!isName(name)) throw new TrialEventError("unknown trial event");
  const allowed = new Set<string>(TRIAL_EVENTS[name]);
  const clean: Record<string, TrialProperty> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (PII.has(key)) throw new TrialEventError("trial event property is personal data");
    if (!allowed.has(key)) throw new TrialEventError(`trial event property ${key} is not allowed`);
    if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") {
      throw new TrialEventError("trial event property must be a scalar");
    }
    clean[key] = value;
  }
  if (name === "signup_submitted" && clean.trial !== true) {
    throw new TrialEventError("signup_submitted requires trial true");
  }
  if (name === "trial_ended" && typeof clean.converted !== "boolean") {
    throw new TrialEventError("trial_ended requires converted");
  }
  return { name, properties: clean };
}
