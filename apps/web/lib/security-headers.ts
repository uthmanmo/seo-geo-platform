/**
 * Security headers for every response. The policy is built per request because the script nonce
 * is new each time. Scripts: same origin plus the nonce, never unsafe-inline. Development adds
 * unsafe-eval because React's dev tooling needs it; production never does.
 */
export interface HeaderOptions {
  nonce: string;
  dev: boolean;
}

export function buildCsp({ nonce, dev }: HeaderOptions): string {
  const script = ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"];
  if (dev) script.push("'unsafe-eval'");
  const directives = [
    "default-src 'self'",
    `script-src ${script.join(" ")}`,
    // Inline style attributes are used by the framework; scripts are the part that must be strict.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  if (!dev) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

/** A fresh, unguessable nonce: 16 random bytes, base64. Uses Web Crypto, so it runs on the edge. */
export function makeNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function securityHeaders(options: HeaderOptions): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Security-Policy": buildCsp(options),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy":
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "X-Frame-Options": "DENY",
  };
  // HSTS only where the site is served over HTTPS (production). Two years, subdomains included.
  // The preload flag is left out on purpose: it is hard to undo (TO DECIDE with the domain).
  if (!options.dev) headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains";
  return headers;
}
