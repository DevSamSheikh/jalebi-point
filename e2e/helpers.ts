import type { Page } from "@playwright/test";

export const TEST_EMAIL = process.env.TEST_USER_EMAIL ?? "";
export const TEST_PASSWORD = process.env.TEST_USER_PASSWORD ?? "";

export function requireCredentials() {
  if (!TEST_EMAIL || !TEST_PASSWORD) {
    throw new Error(
      "Set TEST_USER_EMAIL and TEST_USER_PASSWORD in .env.test before running E2E tests.",
    );
  }
}

/** Logs in through the real login form and waits for the app shell. */
export async function login(page: Page) {
  requireCredentials();
  await page.goto("/login");
  await page.getByLabel(/email/i).fill(TEST_EMAIL);
  await page.getByLabel(/password/i).fill(TEST_PASSWORD);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/generate-token/, { timeout: 30_000 });
}

/** Unique name so repeated runs never collide with the products unique index. */
export function uniqueName(prefix: string) {
  return `${prefix} ${Date.now().toString(36)}`;
}
