// Pure, browser-safe domain normalizer for the home and /free-audit inputs, and the same rule the
// server uses for a new site (sites-service re-exports it, so the two cannot drift). A host with
// non-ASCII labels is converted to its ASCII (punycode) form first, so "مثال.السعودية" is stored as
// xn--mgbh0fb.xn--mgberp4a5d4ar and the DNS check can use it unchanged.
const DOMAIN = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

/** True when the host has a label the URL parser must convert (any character above ASCII). */
function hasNonAscii(value: string): boolean {
  for (const char of value) {
    if ((char.codePointAt(0) ?? 0) > 0x7f) return true;
  }
  return false;
}

/** ToASCII through the URL parser, which applies the IDNA rules; null when it is not a plain host. */
function asciiHost(host: string): string | null {
  try {
    const url = new URL(`http://${host}`);
    if (url.username !== "" || url.password !== "") return null;
    if (url.port !== "" || url.pathname !== "/" || url.search !== "" || url.hash !== "")
      return null;
    return url.hostname;
  } catch {
    return null;
  }
}

/**
 * Takes "https://Example.com/path?x=1", "example.com", "www.example.com." or "مثال.السعودية" to a
 * bare ASCII host, or null.
 */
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
  // An internationalised host becomes its ASCII form, then the same shape check runs on it.
  if (hasNonAscii(s)) {
    const ascii = asciiHost(s);
    if (ascii === null) return null;
    s = ascii.endsWith(".") ? ascii.slice(0, -1) : ascii;
    if (s.length > 253) return null;
  }
  return DOMAIN.test(s) ? s : null;
}
