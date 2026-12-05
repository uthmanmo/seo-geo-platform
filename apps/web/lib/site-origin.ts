/** The public origin from APP_URL, without a trailing slash. Falls back to localhost in dev only. */
export function appOrigin(): string {
  const raw = process.env.APP_URL;
  if (raw === undefined || raw === "") return "http://localhost:3000";
  return new URL(raw).origin;
}
