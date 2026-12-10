import { defineConfig } from "@playwright/test";

// X13b: real-browser journeys on the BUILT app, started by scripts/e2e-browser.ts (throwaway
// database, file mailbox). Four projects: {ar, en} x {desktop, mobile}.
// No retries: a flaky test is a bug to fix, not to hide (WO-X13). Chrome comes from the machine
// (channel "chrome"), so CI downloads no browser.
const baseURL = process.env.E2E_BASE_URL;
if (baseURL === undefined) throw new Error("Run through scripts/e2e-browser.ts (E2E_BASE_URL)");

const outputDir = process.env.E2E_ARTIFACTS;
if (
  outputDir === undefined ||
  !/^\/tmp\/rasad-scratch\/e2e-browser-[a-zA-Z0-9]+\/artifacts$/.test(outputDir)
) {
  throw new Error("Run through scripts/e2e-browser.ts (scratch artifact directory required)");
}

const desktop = { width: 1280, height: 800 };
const mobile = { width: 390, height: 800 };

function project(lang: "ar" | "en", size: "desktop" | "mobile") {
  return {
    name: `${lang}-${size}`,
    metadata: { lang },
    use: {
      channel: "chrome",
      locale: lang === "ar" ? "ar-SA" : "en-US",
      viewport: size === "desktop" ? desktop : mobile,
      isMobile: size === "mobile",
      hasTouch: size === "mobile",
    },
  };
}

export default defineConfig({
  testDir: "./tests",
  retries: 0,
  workers: 2,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  outputDir,
  use: { baseURL, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    project("ar", "desktop"),
    project("ar", "mobile"),
    project("en", "desktop"),
    project("en", "mobile"),
  ],
});
