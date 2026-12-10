// Theme preference (marketing home v3 spec section 4). Three states: system (default), light, dark.
// Stored in the `theme` cookie (one year) with a localStorage mirror. The cookie is only a display
// preference. A tiny inline script in <head> sets data-theme before first paint, so there is no
// white flash; the server also sets it when the cookie is explicit.
export const THEMES = ["system", "light", "dark"] as const;
export type ThemeChoice = (typeof THEMES)[number];
export type ResolvedTheme = "light" | "dark";

export const THEME_COOKIE = "theme";
export const THEME_STORAGE_KEY = "theme";
const ONE_YEAR_SECONDS = 31_536_000;

export function parseTheme(value: string | null | undefined): ThemeChoice {
  return value === "light" || value === "dark" ? value : "system";
}

/** The next choice when the toggle is pressed: system, then light, then dark, then system. */
export function nextTheme(current: ThemeChoice): ThemeChoice {
  return THEMES[(THEMES.indexOf(current) + 1) % THEMES.length] ?? "system";
}

export function resolveTheme(choice: ThemeChoice, systemDark: boolean): ResolvedTheme {
  if (choice === "system") return systemDark ? "dark" : "light";
  return choice;
}

export function themeCookie(choice: ThemeChoice, secure: boolean): string {
  return `${THEME_COOKIE}=${choice}; Path=/; Max-Age=${String(ONE_YEAR_SECONDS)}; SameSite=Lax${secure ? "; Secure" : ""}`;
}

/**
 * Runs in <head> before paint. Reads the cookie, falls back to the localStorage mirror, falls back
 * to the system setting, and sets data-theme. Wrapped in try/catch: a blocked storage must never
 * break the page.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark|system)/);var c=m?m[1]:null;if(!c){try{c=localStorage.getItem("${THEME_STORAGE_KEY}")}catch(e){}}var d=c==="dark"||((c!=="light")&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.setAttribute("data-theme",d?"dark":"light")}catch(e){}})();`;
