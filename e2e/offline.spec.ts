import { expect, test } from "@playwright/test";

import { login, uniqueName } from "./helpers";

/** Bottom-nav link click — client-side navigation works without network. */
async function navTo(page: import("@playwright/test").Page, name: RegExp) {
  await page
    .getByRole("navigation", { name: /main navigation/i })
    .getByRole("link", { name })
    .click();
}

test.describe("offline", () => {
  test("offline orders, status change, and expense queue then sync", async ({
    context,
    page,
  }) => {
    test.setTimeout(180_000);
    const expenseTitle = uniqueName("QA Offline Expense");
    await login(page);

    // Warm up: let the service worker install and control the page so
    // offline reloads are served from cache.
    await page.goto("/generate-token");
    await page.evaluate(() => navigator.serviceWorker?.ready);
    await page.reload();
    await page.waitForLoadState("networkidle");

    const card = page
      .locator("button", { has: page.locator("p.text-lg") })
      .first();
    await expect(card).toBeVisible();

    // Go offline, then create two tokens.
    await context.setOffline(true);

    for (let i = 0; i < 2; i++) {
      await card.click();
      await page.getByRole("button", { name: /^rs 100$/i }).click();
      await page.getByRole("button", { name: /add to order/i }).click();
      await page.getByRole("button", { name: /generate token/i }).click();
      await page
        .getByRole("button", { name: /payment received/i })
        .click();
      await expect(
        page.locator(".thermal-receipt .receipt-page").first(),
      ).toBeAttached({ timeout: 15_000 });
      await page.getByRole("button", { name: /new order/i }).click();
      await expect(card).toBeVisible();
    }

    // Mark one order served while offline (in-app navigation, no reload).
    await navTo(page, /^orders$/i);
    const pendingCard = page
      .locator("xpath=//article[button]")
      .filter({ has: page.getByRole("button", { name: /mark as served/i }) })
      .first();
    await pendingCard.getByRole("button", { name: /mark as served/i }).click();
    await expect(
      page.getByText(/order marked as served/i).first(),
    ).toBeVisible({ timeout: 10_000 });

    // Add an expense while offline.
    await navTo(page, /^revenue$/i);
    await page.getByRole("button", { name: /^add$/i }).first().click();
    await page.locator("#expense-title").fill(expenseTitle);
    await page.locator("#expense-amount").fill("100");
    await page.getByRole("button", { name: /add expense/i }).click();
    await expect(page.locator("li", { hasText: expenseTitle })).toBeVisible({
      timeout: 15_000,
    });

    // Reload while offline: the service worker must serve the app.
    await page.reload();
    await expect(
      page.getByRole("heading", { name: /revenue/i }).first(),
    ).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("li", { hasText: expenseTitle })).toBeVisible();

    // Back online: queued changes sync with no duplicates.
    await context.setOffline(false);
    await page.goto("/generate-token");
    await expect(
      page.getByRole("button", { name: /online\. 0 waiting to sync/i }),
    ).toBeVisible({ timeout: 60_000 });

    await navTo(page, /^orders$/i);
    const tokens = await page
      .locator("article p.font-serif")
      .allInnerTexts();
    const unique = new Set(tokens.map((t) => t.trim()));
    expect(unique.size).toBe(tokens.length);
  });
});
