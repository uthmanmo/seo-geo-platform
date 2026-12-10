// Pure, browser-safe domain normalizer for the home and /free-audit inputs. The same rule as
// normalizeDomain in sites-service.ts (which imports server code and cannot ship to the browser).
// Keep the two in step.
const DOMAIN = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

/** Takes "https://Example.com/path?x=1", "example.com" or "www.example.com." to a bare host, or null. */
export function normalizeDomainInput(input: string): string | null {
  let s = input.trim().toLowerCase();
  if (s === "" || s.length > 253) return null;
  if (s.includes("://")) {
    try {
      s = new URL(s).hostname;
    } catch {
      return null;
    }
  } else {
    s = s.split("/")[0]?.split("?")[0]?.split("#")[0]?.split(":")[0] ?? "";
  }
  if (s.endsWith(".")) s = s.slice(0, -1);
  // A last label of digits only means an IP address, never a site.
  if (/\.[0-9]+$/.test(s)) return null;
  return DOMAIN.test(s) ? s : null;
}
