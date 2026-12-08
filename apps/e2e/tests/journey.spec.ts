import { expect, test } from "@playwright/test";
import { expectNoSeriousAxeViolations, newAccount, verificationToken } from "./helpers.ts";

// The main journey of a new user, in the language and screen size of the project: sign up, verify
// by mail, sign in, create a workspace, switch language and direction by clicking, save the
// profile, download own data, sign out. Every step checks something the user can see.

const LOGOUT = { ar: "تسجيل الخروج", en: "Log out" } as const;

test("sign-up to sign-out", async ({ page }, info) => {
  const lang = info.project.metadata.lang as "ar" | "en";
  const dir = lang === "ar" ? "rtl" : "ltr";
  const account = newAccount();
  const slug = `ws-${account.email.slice(4, 10)}`;

  await test.step("the sign-up page has the right language and direction", async () => {
    await page.goto(`/${lang}/signup`);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(page.locator("html")).toHaveAttribute("dir", dir);
    await expectNoSeriousAxeViolations(page, "signup");
  });

  await test.step("sign up", async () => {
    await page.locator("input[name=name]").fill(account.name);
    await page.locator("input[name=email]").fill(account.email);
    await page.locator("input[name=password]").fill(account.password);
    await page.locator("input[name=adultConfirmed]").check();
    await page.locator("input[name=acceptTerms]").check();
    await page.locator("button[type=submit]").click();
    await page.waitForURL(new RegExp(`/${lang}/verify$`));
  });

  await test.step("the mailed link verifies the address once", async () => {
    const token = await verificationToken(account.email);
    await page.goto(`/${lang}/verify/${token}`);
    await expect(page.locator("p[role=status]")).toBeVisible();
    await expect(page.locator("p[role=alert]")).toHaveCount(0);
    // The link works once.
    await page.goto(`/${lang}/verify/${token}`);
    await expect(page.locator("p[role=alert]")).toBeVisible();
    await page.goto(`/${lang}/login`);
    await expect(page.locator("input[name=email]")).toBeVisible();
  });

  await test.step("a wrong password is refused, the right one signs in", async () => {
    await page.locator("input[name=email]").fill(account.email);
    await page.locator("input[name=password]").fill(`${account.password}x`);
    await page.locator("button[type=submit]").click();
    // The refusal is shown as a status line, not an alert (recorded in docs/STATE.md).
    await expect(page.locator("p[role=status]")).toBeVisible();
    // The form is emptied after a refusal (recorded in docs/STATE.md), so fill both again.
    await page.locator("input[name=email]").fill(account.email);
    await page.locator("input[name=password]").fill(account.password);
    await page.locator("button[type=submit]").click();
    await page.waitForURL((url) => !url.pathname.endsWith("/login"));
  });

  await test.step("create the first workspace", async () => {
    await page.goto(`/${lang}/onboarding`);
    await page.locator("input[name=name]").fill("E2E Workspace");
    await page.locator("input[name=slug]").fill(slug);
    await page.locator("button[type=submit]").click();
    await page.waitForURL(new RegExp(`/${lang}/w/${slug}`));
  });

  await test.step("the settings page passes axe", async () => {
    await page.goto(`/${lang}/w/${slug}/settings`);
    await expect(page.locator("input[name=displayName]")).toBeVisible();
    await expectNoSeriousAxeViolations(page, "settings");
  });

  await test.step("save the profile name", async () => {
    await page.locator("input[name=displayName]").fill("Renamed E2E");
    await page.locator("form:has(input[name=displayName]) button[type=submit]").click();
    await page.waitForURL(/saved=1/);
    await expect(page.locator("input[name=displayName]")).toHaveValue("Renamed E2E");
  });

  await test.step("download own data: wrong password refused, right one gives the file", async () => {
    await page.goto(`/${lang}/w/${slug}/settings`);
    const form = page.locator("form[action='/api/account/export']");
    await form.locator("input[name=password]").fill("not-the-password");
    await form.locator("button[type=submit]").click();
    await page.waitForURL(/exportError=password/);
    await expect(page.locator("p[role=alert]")).toBeVisible();
    await form.locator("input[name=password]").fill(account.password);
    const download = page.waitForEvent("download");
    await form.locator("button[type=submit]").click();
    const file = await (await download).path();
    const { readFile } = await import("node:fs/promises");
    const text = await readFile(file, "utf8");
    expect(text).toContain(account.email);
    expect(text).toContain(slug);
    expect(text).not.toContain(account.password);
    expect(text).not.toMatch(/\$argon2/);
  });

  await test.step("switch language by clicking, direction follows", async () => {
    const other = lang === "ar" ? "en" : "ar";
    await page.goto(`/${lang}/w/${slug}/settings`);
    await page.getByRole("button", { name: lang === "ar" ? "العربية" : "English" }).click();
    await page.getByRole("menuitem", { name: lang === "ar" ? "English" : "العربية" }).click();
    await page.waitForURL(new RegExp(`/${other}/w/${slug}/settings`));
    await expect(page.locator("html")).toHaveAttribute("lang", other);
    await expect(page.locator("html")).toHaveAttribute("dir", other === "ar" ? "rtl" : "ltr");
  });

  await test.step("sign out, and the old session no longer opens the app", async () => {
    const other = lang === "ar" ? "en" : "ar";
    await page.getByRole("button", { name: LOGOUT[other] }).click();
    await page.waitForURL(/\/login/);
    await page.goto(`/${other}/w/${slug}/settings`);
    await page.waitForURL(/\/login/);
  });
});
