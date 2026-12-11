import { expect, test } from "@playwright/test";
import { expectNoSeriousAxeViolations } from "./helpers.ts";

const langText = {
  en: {
    example: "Example audit report",
    disclaimer: "No website was scanned",
    run: "Run it on your site",
  },
  ar: { example: "مثال على تقرير الفحص", disclaimer: "لم يفحص أي موقع", run: "افحص موقعك" },
} as const;

test("home example, pricing links and final domain entry", async ({ page, context }, info) => {
  const lang = info.project.metadata.lang as "en" | "ar";
  if (process.env.RASAD_CAPTURE_HOME === "dark") {
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  }
  const copy = langText[lang];
  await page.goto(`/${lang}`);
  const main = page.getByRole("main");
  const links = main.locator(`a[href="/${lang}/sample-report"]`);
  await expect(links).toHaveCount(1);
  const sample = main.locator('section[aria-labelledby="home-sample-title"]');
  await expect(sample.getByRole("heading", { name: copy.example })).toBeVisible();
  await expect(sample.getByText(copy.disclaimer, { exact: false })).toBeVisible();
  const menus = page.locator(`header a[href="/${lang}/sample-report"]`);
  await expect(menus).toHaveCount(2);
  const fits = () =>
    page.evaluate<boolean>("document.documentElement.scrollWidth <= window.innerWidth");
  await page.evaluate("document.fonts.ready.then(() => undefined)");
  expect(await fits()).toBe(true);
  // Freeze the decorative sweep at its widest rotated bounds, not a random animation frame.
  await page.addStyleTag({
    content:
      ".radar-section__sweep { animation: none !important; transform: rotate(45deg) !important; }",
  });
  expect(await fits()).toBe(true);
  await expectNoSeriousAxeViolations(page, "home example and content");
  if (process.env.RASAD_CAPTURE_HOME !== undefined) {
    const captures = [
      ["radar", ".radar-section__visual"],
      ["overview", "#home-steps-title"],
      ["sample", "#home-sample-title"],
      ["features", "#home-features-title"],
      ["use", "#home-use-title"],
      ["stats", "#home-stats-title"],
      ["trust", "#home-trust-title"],
      ["final", "#home-final-title"],
    ] as const;
    for (const [name, selector] of captures) {
      await page.locator(selector).scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath(`home-${name}.png`) });
    }
  }
  await links.click();
  await expect(page).toHaveURL(new RegExp(`/${lang}/sample-report$`));
  await expect(main.getByRole("heading", { level: 1, name: copy.example })).toBeVisible();
  await expect(page.locator("body > header")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
  await page.evaluate("document.fonts.ready.then(() => undefined)");
  expect(await fits()).toBe(true);
  await expectNoSeriousAxeViolations(page, "sample report");
  if (process.env.RASAD_CAPTURE_HOME !== undefined) {
    await page.screenshot({ path: info.outputPath("sample-report.png"), fullPage: true });
  }
  await main.getByRole("link", { name: copy.run, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${lang}#home-domain$`));
  const agencyPlan = main.locator(`a[href="/${lang}/pricing#page-pricing-agency"]`);
  await agencyPlan.click();
  await expect(page).toHaveURL(new RegExp(`/${lang}/pricing#page-pricing-agency$`));
  await expect(page.locator("#page-pricing-agency")).toBeVisible();
  await page.goto(`/${lang}`);
  await context.route(`**/${lang}/free-audit?domain=example.com`, (route) =>
    route.fulfill({ status: 200, body: "Navigation reached test target" }),
  );
  await main.locator("#home-final-domain").fill("https://example.com/path?q=test");
  await main.locator("#home-final-domain").press("Enter");
  await expect(page).toHaveURL(new RegExp(`/${lang}/free-audit\\?domain=example\\.com$`));
});
