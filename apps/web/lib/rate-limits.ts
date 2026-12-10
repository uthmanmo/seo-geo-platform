import { PgRateLimiter, type RateLimiter, type RateRule } from "@seo-geo/auth";
import { getPool } from "./db-pool";

/**
 * Limits for actions a signed-in user can repeat. The numbers are starting values, TO VERIFY with
 * real use. Each is counted per user id.
 */
export const RULES = {
  workspaceCreate: { name: "workspace.create", windowSeconds: 3600, max: 5 },
  profileSave: { name: "profile.save", windowSeconds: 600, max: 20 },
  sessionRevoke: { name: "session.revoke", windowSeconds: 600, max: 30 },
  memberChange: { name: "member.change", windowSeconds: 600, max: 60 },
  siteChange: { name: "site.change", windowSeconds: 600, max: 30 },
  // Each check makes network requests to the user's own site, so it is limited harder.
  siteCheck: { name: "site.check", windowSeconds: 600, max: 15 },
  // Starting an audit makes the site crawl later (P1). Per user, per hour. TO VERIFY with the owner:
  // the number is a starting value, not a product decision.
  auditStart: { name: "audit.start", windowSeconds: 3600, max: 10 },
  // A manual AI check costs credits and, once live, real provider money. Per user, per hour. TO VERIFY with
  // the owner: a starting value, the plan cap and the credits are the real bounds.
  aiCheck: { name: "ai.check", windowSeconds: 3600, max: 20 },
  // The export reads many rows and needs the password: a few per hour is enough. TO VERIFY with the owner.
  dataExport: { name: "data.export", windowSeconds: 3600, max: 3 },
  // Accepting an invite takes a 256-bit token, so guessing is hopeless; the limit only stops a script from hammering the endpoint. TO VERIFY.
  inviteAccept: { name: "invite.accept", windowSeconds: 600, max: 10 },
  // US-1.5 public free AI-readiness tool. Anonymous: counted per hashed client address, plus one
  // global daily ceiling. Starting values, TO VERIFY with the owner.
  freeToolClient: { name: "tool.aiReadiness", windowSeconds: 3600, max: 5 },
  freeToolGlobal: { name: "tool.aiReadiness.global", windowSeconds: 86_400, max: 500 },
} as const satisfies Record<string, RateRule>;

let limiter: RateLimiter | undefined;
function getLimiter(): RateLimiter {
  limiter ??= new PgRateLimiter(getPool());
  return limiter;
}

/**
 * True when the user is within the limit. When the counter cannot be read (database error) the
 * answer is false: a sensitive action is refused rather than allowed without a count.
 */
export async function withinLimit(
  rule: RateRule,
  userId: string,
  limiter: RateLimiter = getLimiter(),
): Promise<boolean> {
  try {
    return (await limiter.hit(rule, userId)).allowed;
  } catch {
    return false;
  }
}
