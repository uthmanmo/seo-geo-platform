import { expect, test } from "@playwright/test";

test("marketing reveals fire once and reduced motion does not hide content", async ({
  page,
}, info) => {
  const lang = info.project.metadata.lang as "ar" | "en";
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(`/${lang}`);
  const steps = page.locator('[aria-labelledby="home-steps-title"]');
  const heading = steps.getByRole("heading", { level: 2 });
  await expect(page.locator("html")).toHaveAttribute("data-marketing-motion", "ready");
  const signal = page.locator(".prism-signal");
  await expect(signal).toBeVisible();
  await expect(signal).toHaveAttribute("aria-hidden", "true");
  const trace = signal.locator(".prism-signal__pulse").first();
  await expect(trace).toHaveCSS("animation-name", "prism-trace");
  await expect(heading).not.toHaveAttribute("data-motion-played", "true");
  await heading.scrollIntoViewIfNeeded();
  await expect(heading).toHaveAttribute("data-motion-played", "true");
  await expect(heading).toBeVisible();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(trace).toHaveCSS("animation-name", "none");
  await heading.scrollIntoViewIfNeeded();
  await expect(heading).not.toHaveAttribute("data-motion-played", "true");
  await expect(heading).toBeVisible();
  expect(await page.evaluate<number>("document.documentElement.scrollWidth")).toBe(
    page.viewportSize()?.width,
  );
});

test("the sample and controls are still visible without JavaScript", async ({ browser }, info) => {
  const lang = info.project.metadata.lang as "ar" | "en";
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await ctx.newPage();
    const baseURL = info.project.use.baseURL;
    if (baseURL === undefined) throw new Error("missing test base URL");
    await page.goto(new URL(`/${lang}`, baseURL).href);
    await expect(page.locator("#home-sample-title")).toBeVisible();
    await expect(page.locator("#home-domain")).toBeVisible();
    await expect(page.locator(".prism-signal")).toBeVisible();
    await expect(page.locator(".prism-signal__pulse").first()).toHaveCSS("animation-name", "none");
  } finally {
    await ctx.close();
  }
});

test("pricing and MCP do not cause horizontal scrolling", async ({ page }, info) => {
  const lang = info.project.metadata.lang as "ar" | "en";
  for (const path of ["pricing", "mcp"]) {
    await page.goto(`/${lang}/${path}`);
    expect(await page.evaluate<number>("document.documentElement.scrollWidth")).toBe(
      page.viewportSize()?.width,
    );
  }
});
