import { expect, test } from "@playwright/test";
import { expectNoSeriousAxeViolations } from "./helpers.ts";

// The public and sign-in pages in a real browser: language, direction, a title, and no serious or
// critical axe violation. (The jsdom tests in apps/web cover the markup; this covers the painted page.)

const PAGES = [
  "",
  "/login",
  "/signup",
  "/forgot",
  "/terms",
  "/privacy",
  "/contact",
  "/crawler",
  "/pricing",
];

for (const path of PAGES) {
  test(`public page ${path === "" ? "home" : path}`, async ({ page }, info) => {
    const lang = info.project.metadata.lang as "ar" | "en";
    const response = await page.goto(`/${lang}${path}`);
    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(page.locator("html")).toHaveAttribute("dir", lang === "ar" ? "rtl" : "ltr");
    expect((await page.title()).trim().length).toBeGreaterThan(0);
    await expectNoSeriousAxeViolations(page, path === "" ? "home" : path);
  });
}

test("footer links open the localized example and home", async ({ page }, info) => {
  const lang = info.project.metadata.lang as "ar" | "en";
  await page.goto(`/${lang}`);
  const footer = page.getByRole("contentinfo");
  const sample = footer.getByRole("link", {
    name: lang === "ar" ? "تقرير نموذجي" : "Sample report",
  });
  await sample.click();
  await expect(page).toHaveURL(`/${lang}/sample-report`);
  await expect(page.getByRole("main")).toContainText(
    lang === "ar" ? "بيانات افتراضية" : "Fictional data",
  );
  await footer.locator(`a[href="/${lang}"]`).click();
  await expect(page).toHaveURL(`/${lang}`);
});
