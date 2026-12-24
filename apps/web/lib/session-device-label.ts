import { userAgentFromString } from "next/server";

const BROWSERS = new Set(["Chrome", "Edge", "Firefox", "Opera", "Samsung Internet", "Safari"]);
const PLATFORMS = new Set(["Android", "Chromium OS", "iOS", "Linux", "Mac OS", "Windows"]);

/** Best-effort display only. A User-Agent is not proof of identity or device. */
export function sessionDeviceLabel(agent: string | null): string | null {
  if (!agent || agent.length > 1024) return null;
  const { browser, os } = userAgentFromString(agent);
  const browserName = browser.name?.replace(/^Mobile /, "").replace(/ Mobile$/, "");
  const parts = [
    browserName && BROWSERS.has(browserName) ? browserName : null,
    os.name && PLATFORMS.has(os.name) ? (os.name === "Mac OS" ? "macOS" : os.name) : null,
  ].filter((part) => part !== null);
  // Never echo the original request header, version or device model.
  return parts.length > 0 ? parts.join(" · ") : null;
}
