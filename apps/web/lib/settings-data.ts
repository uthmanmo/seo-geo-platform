import { cookies } from "next/headers";
import type { NumberingSystem, Preferences } from "@seo-geo/auth";
import { getAuthServer } from "./auth-service";

export interface SessionRow {
  sessionId: string;
  userAgent: string | null;
  lastSeenAt: Date;
  current: boolean;
}

export interface SettingsData {
  preferences: Preferences;
  sessions: SessionRow[];
}

/** The session cookie value on the server, or undefined when there is none. */
export async function readSessionToken(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(getAuthServer().cookieName)?.value;
}

/**
 * The signed-in user's preferences and active sessions, read with the session cookie so the user
 * id comes from the validated session. Any failure gives null and the page shows an error.
 */
export async function loadSettings(): Promise<SettingsData | null> {
  try {
    const token = await readSessionToken();
    if (token === undefined) return null;
    const { service } = getAuthServer();
    const [preferences, sessions] = await Promise.all([
      service.getPreferences(token),
      service.listSessions(token),
    ]);
    if (preferences === null || sessions === null) return null;
    return {
      preferences,
      sessions: sessions.map((row) => ({
        sessionId: row.sessionId,
        userAgent: row.userAgent,
        lastSeenAt: row.lastSeenAt,
        current: row.current,
      })),
    };
  } catch {
    return null;
  }
}

/** The digit style for numbers on screen. Any failure falls back to Western digits. */
export async function readNumbering(): Promise<NumberingSystem> {
  try {
    const token = await readSessionToken();
    if (token === undefined) return "latn";
    const preferences = await getAuthServer().service.getPreferences(token);
    return preferences?.numberingSystem ?? "latn";
  } catch {
    return "latn";
  }
}
