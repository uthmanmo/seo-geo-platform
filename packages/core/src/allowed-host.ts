// Shared rule: which host names belong to a verified site (WO-P1-02C).
// The verified domain itself and its `www.` form, nothing else. Used by BOTH site verification
// and the crawler, so the two cannot drift apart. Moved here unchanged from site-verification.ts.

/** True when `host` is the verified `domain` or `www.<domain>`. `domain` is a bare lower-case name. */
export function isAllowedHost(host: string, domain: string): boolean {
  const h = host.toLowerCase();
  return h === domain || h === `www.${domain}`;
}

/** Same, for a full URL. Unparseable input is not allowed. */
export function isAllowedUrl(url: string, domain: string): boolean {
  try {
    return isAllowedHost(new URL(url).hostname, domain);
  } catch {
    return false;
  }
}
