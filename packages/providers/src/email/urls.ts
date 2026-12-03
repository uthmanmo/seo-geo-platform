import { EmailTemplateError } from "./types.js";

/** Same-origin absolute URL. The path is not included in errors (it may be a secret token). */
export function absoluteUrl(appUrl: string, path: string): string {
  let base: URL;
  try {
    base = new URL(appUrl);
  } catch {
    throw new EmailTemplateError("appUrl must be an absolute http(s) URL");
  }
  if (base.protocol !== "http:" && base.protocol !== "https:") {
    throw new EmailTemplateError("appUrl must be an absolute http(s) URL");
  }
  if (
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("\\") ||
    path.includes("://")
  ) {
    throw new EmailTemplateError("path must be a same-origin absolute path");
  }
  const url = new URL(path, base);
  if (url.origin !== base.origin) {
    throw new EmailTemplateError("path must be a same-origin absolute path");
  }
  return url.toString();
}
