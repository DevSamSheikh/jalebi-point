import { expect, test, type Page } from "@playwright/test";

import { login } from "./helpers";

/** Sets the device code through the real Settings > "This device" card. */
async function setDeviceCode(page: Page, code: string) {
  await page.goto("/settings");
  const input = page.getByLabel(/device code/i);
  await expect(input).toBeVisible({ timeout: 15_000 });
  await input.fill(code);
  await page
    .getByRole("button", { name: /save device code/i })
    .click();
  await expect(
    page.getByText(/device code saved on this device/i),
  ).toBeVisible({ timeout: 15_000 });
}

async function createToken(page: Page) {
  const card = page
    .locator("button", { has: page.locator("p.text-lg") })
    .first();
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
  return (await receipt.locator("p.text-4xl").innerText()).trim();
}

test.describe("device codes", () => {
  test("devices A and B create token 1 without a conflict", async ({
    browser,
  }) => {
    test.setTimeout(180_000);

    // Two browser contexts = two devices, each with its own device code.
    const context1 = await browser.newContext();
    const context2 = await browser.newContext();
    const page1 = await context1.newPage();
    const page2 = await context2.newPage();

    try {
      await login(page1);
      await login(page2);

      await setDeviceCode(page1, "A");
      await setDeviceCode(page2, "b"); // lowercase is stored uppercase

      await page1.goto("/generate-token");
      await page2.goto("/generate-token");

      // Warm up service workers, then create both tokens while offline.
      await page1.evaluate(() => navigator.serviceWorker?.ready);
      await page2.evaluate(() => navigator.serviceWorker?.ready);
      await page1.reload();
      await page2.reload();
      await page1.waitForLoadState("networkidle");
      await page2.waitForLoadState("networkidle");

      await context1.setOffline(true);
      await context2.setOffline(true);

      const [label1, label2] = await Promise.all([
        createToken(page1),
        createToken(page2),
      ]);

      // Different codes -> different labels even for the same token number.
      expect(label1).not.toBe(label2);
      expect(label1).toMatch(/^T-A\d+$/);
      expect(label2).toMatch(/^T-B\d+$/);

      // Back online: both queued orders sync to the server.
      await context1.setOffline(false);
      await context2.setOffline(false);

      await page1.goto("/generate-token");
      await expect(
        page1.getByRole("button", { name: /online\. 0 waiting to sync/i }),
      ).toBeVisible({ timeout: 60_000 });
      await page2.goto("/generate-token");
      await expect(
        page2.getByRole("button", { name: /online\. 0 waiting to sync/i }),
      ).toBeVisible({ timeout: 60_000 });

      // Orders page: both tokens appear and neither is flagged as a
      // token conflict, because (order_date, device_code, token_number)
      // differs per device.
      await page1.goto("/orders");
      await page1.waitForLoadState("networkidle");

      // Each order card is an <article> nested inside the page-level
      // <article>, so locate the token text and walk up to its card.
      const card1 = page1
        .getByText(label1, { exact: true })
        .first()
        .locator("xpath=ancestor::article[1]");
      const card2 = page1
        .getByText(label2, { exact: true })
        .first()
        .locator("xpath=ancestor::article[1]");

      await expect(card1).toBeVisible({ timeout: 30_000 });
      await expect(card2).toBeVisible({ timeout: 30_000 });
      await expect(card1).not.toContainText(/token conflict/i);
      await expect(card2).not.toContainText(/token conflict/i);
    } finally {
      await context1.close();
      await context2.close();
    }
  });
});
