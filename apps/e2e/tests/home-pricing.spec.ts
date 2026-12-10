import { expect, test } from "@playwright/test";
import { expectNoSeriousAxeViolations } from "./helpers.ts";

const text = {
  en: { monthly: "Monthly", yearly: "Annual" },
  ar: { monthly: "شهري", yearly: "سنوي" },
} as const;

test("home pricing and FAQ are keyboard accessible and fit the viewport", async ({
  page,
}, info) => {
  const lang = info.project.metadata.lang as "ar" | "en";
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`/${lang}`);
  const body = page.locator("main");
  const monthly = body.getByRole("radio", { name: text[lang].monthly });
  const annual = body.getByRole("radio", { name: text[lang].yearly });
  await expect(monthly).toBeChecked();
  const price = body.locator("p[aria-live=polite]").first();
  await expect(price).toContainText("$29");
  await annual.focus();
  await page.keyboard.press("Space");
  await expect(annual).toBeChecked();
  await expect(price).toContainText("$278.40");
  await expect(price.locator("number-flow-react")).toBeVisible();
  await monthly.focus();
  await page.keyboard.press("Space");
  await expect(monthly).toBeChecked();
  await expect(price).toContainText("$29");
  const faq = page.locator('section[aria-labelledby="home-faq-title"]');
  await expect(faq.locator("summary")).toHaveCount(6);
  await faq.locator("summary").first().focus();
  await page.keyboard.press("Enter");
  await expect(faq.locator("details[open]")).toHaveCount(1);
  await expect(faq.locator("details[open] p")).toBeVisible();
  const fits = await page.evaluate<boolean>(
    "document.documentElement.scrollWidth <= window.innerWidth",
  );
  expect(fits).toBe(true);
  if (process.env.RASAD_CAPTURE_PRICING === "1") {
    await annual.focus();
    await page.keyboard.press("Space");
    await expect(price).toContainText("$278.40");
    await price.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("annual-pricing.png") });
    await faq.locator("details[open]").scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("open-faq.png") });
  }
  await expectNoSeriousAxeViolations(page, "home pricing and FAQ");
  await page.goto(`/${lang}/pricing`);
  await expect(page.getByRole("radio", { name: text[lang].monthly })).toBeChecked();
  expect(
    await page.evaluate<boolean>("document.documentElement.scrollWidth <= window.innerWidth"),
  ).toBe(true);
});
