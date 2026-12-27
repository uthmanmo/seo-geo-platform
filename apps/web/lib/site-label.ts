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
