import { expect, test } from "@playwright/test";

import { login, requireCredentials, TEST_EMAIL } from "./helpers";

test.describe("auth", () => {
  test("logged-out users are redirected to login", async ({ page }) => {
    await page.goto("/orders");
    await page.waitForURL(/\/login/);
    await expect(page).toHaveURL(/next=%2Forders/);
  });

  test("root redirects to login when logged out", async ({ page }) => {
    await page.goto("/");
    await page.waitForURL(/\/login/);
  });

  test("login with wrong password shows an error", async ({ page }) => {
    requireCredentials();
    await page.goto("/login");
    await page.getByLabel(/email/i).fill(TEST_EMAIL);
    await page.getByLabel(/password/i).fill("definitely-wrong-password");
    await page.getByRole("button", { name: /sign in/i }).click();
    await expect(page.getByRole("alert")).toBeVisible({ timeout: 15_000 });
    await expect(page).toHaveURL(/\/login/);
  });

  test("login and logout", async ({ page }) => {
    await login(page);
    await expect(page).toHaveURL(/\/generate-token/);

    // Log out from settings.
    await page.goto("/settings");
    await page.getByRole("button", { name: /log out|logout/i }).first().click();
    await page.waitForURL(/\/login/, { timeout: 30_000 });

    // Session is gone: protected pages redirect again.
    await page.goto("/orders");
    await page.waitForURL(/\/login/);
  });
});
