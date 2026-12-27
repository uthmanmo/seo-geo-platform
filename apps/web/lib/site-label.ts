import { domainToUnicode } from "node:url";

/**
 * The label a stored host is shown with. A host that carries a punycode label is displayed in
 * Unicode, which is how the owner typed it ("مثال.السعودية"); every other host is shown as stored.
 * The stored value never changes: DNS, the ownership check and every URL built from it use ASCII.
 */
export function siteLabel(domain: string): string {
  if (!domain.toLowerCase().includes("xn--")) return domain;
  try {
    const unicode = domainToUnicode(domain);
    return unicode === "" ? domain : unicode;
  } catch {
    return domain;
  }
}

/**
 * How one site is titled on screen: the display name the owner gave it, or the domain when the two
 * are the same. The secondary line is the Unicode domain only when the name differs from it, so a
 * site that was never named is not shown twice.
 */
export function siteTitle(site: { domain: string; displayName?: string }): {
  title: string;
  secondary: string | null;
} {
  const domain = siteLabel(site.domain);
  const name = site.displayName?.trim() ?? "";
  if (name === "" || name === site.domain || name === domain) {
    return { title: domain, secondary: null };
  }
  return { title: name, secondary: domain };
}
