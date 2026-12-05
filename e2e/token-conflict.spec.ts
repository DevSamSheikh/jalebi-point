import { expect, test } from "@playwright/test";

import { login } from "./helpers";

// This test requires the token_conflict migrations to be applied to the test Supabase project.
// Apply migrations 20261205170000, 20261205180000, and 20261205190000 before running.
test.describe.skip("token conflict", () => {
  test("two devices with same token number sync without losing sales", async ({
    browser,
  }) => {
    test.setTimeout(180_000);

    // Create two browser contexts (simulating two devices)
    const context1 = await browser.newContext();
    const context2 = await browser.newContext();

    const page1 = await context1.newPage();
    const page2 = await context2.newPage();

    try {
      // Login both devices
      await login(page1);
      await login(page2);

      // Go to generate-token page on both
      await page1.goto("/generate-token");
      await page2.goto("/generate-token");

      // Warm up service workers
      await page1.evaluate(() => navigator.serviceWorker?.ready);
      await page2.evaluate(() => navigator.serviceWorker?.ready);
      await page1.reload();
      await page2.reload();
      await page1.waitForLoadState("networkidle");
      await page2.waitForLoadState("networkidle");

      // Get the first product card on both pages
      const card1 = page1
        .locator("button", { has: page1.locator("p.text-lg") })
        .first();
      const card2 = page2
        .locator("button", { has: page2.locator("p.text-lg") })
        .first();

      await expect(card1).toBeVisible();
      await expect(card2).toBeVisible();

      // Go offline on both devices
      await context1.setOffline(true);
      await context2.setOffline(true);

      // Create token 1 on device 1 (offline)
      await card1.click();
      await page1.getByRole("button", { name: /^rs 100$/i }).click();
      await page1.getByRole("button", { name: /add to order/i }).click();
      await page1.getByRole("button", { name: /generate token/i }).click();
      await page1
        .getByRole("button", { name: /payment received/i })
        .click();
      await expect(
        page1.locator(".thermal-receipt .receipt-page").first(),
      ).toBeAttached({ timeout: 15_000 });

      // Create token 1 on device 2 (offline) - same token number
      await card2.click();
      await page2.getByRole("button", { name: /^rs 100$/i }).click();
      await page2.getByRole("button", { name: /add to order/i }).click();
      await page2.getByRole("button", { name: /generate token/i }).click();
      await page2
        .getByRole("button", { name: /payment received/i })
        .click();
      await expect(
        page2.locator(".thermal-receipt .receipt-page").first(),
      ).toBeAttached({ timeout: 15_000 });

      // Go online on both devices
      await context1.setOffline(false);
      await context2.setOffline(false);

      // Wait for sync to complete on both devices
      await page1.goto("/generate-token");
      await page2.goto("/generate-token");

      await expect(
        page1.getByRole("button", { name: /online\. 0 waiting to sync/i }),
      ).toBeVisible({ timeout: 60_000 });
      await expect(
        page2.getByRole("button", { name: /online\. 0 waiting to sync/i }),
      ).toBeVisible({ timeout: 60_000 });

      // Check orders page on device 1
      await page1.goto("/orders");
      await page1.waitForLoadState("networkidle");

      // Should see two orders with token 1 (one may have conflict badge)
      const orderCards = await page1.locator("article").all();
      let tokenOneCount = 0;
      let conflictCount = 0;

      for (const card of orderCards) {
        const text = await card.textContent();
        if (text?.includes("Token 1")) {
          tokenOneCount++;
          if (text?.includes("Token conflict")) {
            conflictCount++;
          }
        }
      }

      // Both orders should be on the server (synced from both devices)
      expect(tokenOneCount).toBeGreaterThanOrEqual(2);
      // At least one should be flagged as conflict
      expect(conflictCount).toBeGreaterThanOrEqual(1);

      // Check revenue page to verify both orders are counted
      await page1.goto("/revenue");
      await page1.waitForLoadState("networkidle");

      // Revenue should show at least Rs 200 (two orders of Rs 100 each)
      const revenueText = await page1.locator("body").textContent();
      expect(revenueText).toContain("Rs 200");
    } finally {
      await context1.close();
      await context2.close();
    }
  });
});
