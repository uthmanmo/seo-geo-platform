import { flags, type FlagName } from "@seo-geo/core";

const readRoles: ReadonlySet<unknown> = new Set([
  "super_admin",
  "ops_admin",
  "analyst",
  "security_officer",
]);

// Review new entries before making them visible. This is not a runtime config inventory.
const displayFlags = [
  "geo",
  "reports",
  "freeTools",
  "gscConnect",
  "ga4Connect",
] as const satisfies readonly FlagName[];

type VerifiedSession = Readonly<{ userId: string; emailVerified: boolean }>;
type RoleLookup = (userId: string) => Promise<Readonly<{ userId: string; role: unknown }> | null>;

type FlagDefaults = Readonly<{
  source: "code_defaults";
  flags: readonly Readonly<{ name: (typeof displayFlags)[number]; defaultEnabled: boolean }>[];
}>;

/** The lookup must be backed by the same verified server session. */
export async function readAdminFlagDefaults(
  session: VerifiedSession | null,
  lookup: RoleLookup,
): Promise<FlagDefaults | null> {
  if (session?.emailVerified !== true) return null;
  const userId = session.userId;
  try {
    const assignment = await lookup(userId);
    if (assignment?.userId !== userId || !readRoles.has(assignment.role)) return null;
    return {
      source: "code_defaults",
      flags: displayFlags.map((name) => ({ name, defaultEnabled: flags[name] })),
    };
  } catch {
    return null;
  }
}
