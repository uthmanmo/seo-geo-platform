import { cookies } from "next/headers";
import { getAuthServer } from "./auth-service";

export interface AppSession {
  userId: string;
  emailVerified: boolean;
  totpVerified?: true;
}

/** Pure part: a missing cookie never reaches the validator, and a validator error means no session. */
export async function resolveSession(
  cookieValue: string | undefined,
  validate: (token: string) => Promise<AppSession | null>,
): Promise<AppSession | null> {
  if (cookieValue === undefined || cookieValue === "") return null;
  try {
    const info = await validate(cookieValue);
    return info === null
      ? null
      : {
          userId: info.userId,
          emailVerified: info.emailVerified,
          ...(info.totpVerified === true ? { totpVerified: true as const } : {}),
        };
  } catch {
    return null;
  }
}

/** Reads the session cookie on the server. Any failure (database down included) is "signed out". */
export async function getSession(): Promise<AppSession | null> {
  const store = await cookies();
  const { service, cookieName } = getAuthServer();
  return resolveSession(store.get(cookieName)?.value, (token) => service.validateSession(token));
}

/** Where a request without a usable session goes. No return path is carried (no open redirect). */
export function sessionRedirect(lang: string, session: AppSession | null): string | null {
  if (session === null) return `/${lang}/login`;
  if (!session.emailVerified) return `/${lang}/verify`;
  return null;
}
