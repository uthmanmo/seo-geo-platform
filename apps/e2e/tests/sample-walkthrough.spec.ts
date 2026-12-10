import { expect, test } from "@playwright/test";

test("the demo switches sample views without implying live data", async ({ page }, info) => {
  const lang = info.project.metadata.lang as "ar" | "en";
  await page.goto(`/${lang}`);
  const demo = page.locator("[data-sample-walkthrough]");
  await expect(demo.getByRole("heading", { level: 3 })).toBeVisible();
  await expect(demo.locator("[data-demo-disclaimer]")).toContainText(
    lang === "ar" ? "بيانات افتراضية" : "Fictional data",
  );
  const views = demo.locator("details");
  await expect(views).toHaveCount(3);
  await expect(views.first()).toHaveAttribute("open", "");
  await views.nth(1).locator("summary").click();
  await expect(views.nth(1)).toHaveAttribute("open", "");
  await expect(views.first()).not.toHaveAttribute("open", "");
  await views.nth(2).locator("summary").press("Enter");
  await expect(views.nth(2)).toHaveAttribute("open", "");
  await expect(views.nth(1)).not.toHaveAttribute("open", "");
  await expect(demo.locator("[data-demo-disclaimer]")).toBeVisible();
});
