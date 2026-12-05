import { expect, test, type Page } from "@playwright/test";

import { login } from "./helpers";

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Today's "Sales" summary card on the Revenue page (default period is today). */
function salesCard(page: Page) {
  return page
    .locator("div.rounded-xl")
    .filter({ has: page.getByText("Sales", { exact: true }) })
    .first();
}

async function readTodaySales(page: Page) {
  await page.goto("/revenue");
  await page.waitForLoadState("networkidle");
  const value = salesCard(page).locator("p", { hasText: /^Rs/ }).first();
  await expect(value).toBeVisible({ timeout: 15_000 });
  const text = await value.innerText();
  return Number(text.replace(/[^\d]/g, ""));
}

test.describe("token conflict", () => {
  test("two devices with same token number sync without losing sales", async ({
    browser,
  }) => {
    test.setTimeout(180_000);

    // Two browser contexts = two devices. Neither has a device code, so both
    // orders get device_code = NULL — the exact clash scenario.
    const context1 = await browser.newContext();
    const context2 = await browser.newContext();
    const page1 = await context1.newPage();
    const page2 = await context2.newPage();

    const createToken = async (page: Page, card: ReturnType<Page["locator"]>) => {
      await card.click();
      await page.getByRole("button", { name: /^rs 100$/i }).click();
      await page.getByRole("button", { name: /add to order/i }).click();
      await page.getByRole("button", { name: /generate token/i }).click();
      await page
        .getByRole("button", { name: /payment received/i })
        .click();
      const receipt = page
        .locator(".thermal-receipt .receipt-page")
        .first();
      await expect(receipt).toBeAttached({ timeout: 15_000 });
      // Customer copy shows the token label in the large number line.
      const label = (
        await receipt.locator("p.text-4xl").innerText()
      ).trim();
      return label;
    };

    try {
      await login(page1);
      await login(page2);

      await page1.goto("/generate-token");
      await page2.goto("/generate-token");

      // Warm up service workers, then snapshot today's sales as a baseline.
      await page1.evaluate(() => navigator.serviceWorker?.ready);
      await page2.evaluate(() => navigator.serviceWorker?.ready);
      await page1.reload();
      await page2.reload();
      await page1.waitForLoadState("networkidle");
      await page2.waitForLoadState("networkidle");

      const baselineSales = await readTodaySales(page1);
      await page1.goto("/generate-token");
      await page1.waitForLoadState("networkidle");

      const card1 = page1
        .locator("button", { has: page1.locator("p.text-lg") })
        .first();
      const card2 = page2
        .locator("button", { has: page2.locator("p.text-lg") })
        .first();
      await expect(card1).toBeVisible();
      await expect(card2).toBeVisible();

      // Both devices go offline and create a token. Because both pulled the
      // same server orders, their counters agree and produce the same number.
      await context1.setOffline(true);
      await context2.setOffline(true);

      const tokenLabel1 = await createToken(page1, card1);
      const tokenLabel2 = await createToken(page2, card2);

      // Prove the clash really happened: identical token labels.
      expect(tokenLabel2).toBe(tokenLabel1);

      // Back online: both queued orders sync to the server.
      await context1.setOffline(false);
      await context2.setOffline(false);

      await page1.goto("/generate-token");
      await page2.goto("/generate-token");
      await expect(
        page1.getByRole("button", { name: /online\. 0 waiting to sync/i }),
      ).toBeVisible({ timeout: 60_000 });
      await expect(
        page2.getByRole("button", { name: /online\. 0 waiting to sync/i }),
      ).toBeVisible({ timeout: 60_000 });

      // Orders page (reads the local cache, refreshed by sync + realtime):
      // both orders must appear under the same token label.
      await page1.goto("/orders");
      await page1.waitForLoadState("networkidle");

      const exactToken = new RegExp(`^${escapeRegExp(tokenLabel1)}$`);
      const tokenCards = page1
        .locator("xpath=//article[button]")
        .filter({
          has: page1.locator("p.font-serif").filter({ hasText: exactToken }),
        });

      // Wait for the pull/realtime refresh to deliver both orders.
      await expect(tokenCards).toHaveCount(2, { timeout: 30_000 });

      // Exactly one of the two must be flagged as a token conflict.
      await expect(
        tokenCards.filter({ hasText: "Token conflict" }),
      ).toHaveCount(1);

      // Revenue for today must count both orders (+Rs 200).
      await expect(async () => {
        const sales = await readTodaySales(page1);
        expect(sales).toBe(baselineSales + 200);
      }).toPass({ timeout: 30_000 });
    } finally {
      await context1.close();
      await context2.close();
    }
  });
});
