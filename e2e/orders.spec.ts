import { expect, test } from "@playwright/test";

import { login } from "./helpers";

test.describe("orders", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
    await page.goto("/orders");
  });

  test("search filters orders by token and product", async ({ page }) => {
    const search = page.getByLabel(/search orders/i);
    await search.fill("zzz-no-match-zzz");
    await expect(page.getByText(/no matching orders/i)).toBeVisible();
    await search.fill("");

    // If any orders exist today, searching a product name narrows the list.
    const cards = page.locator("xpath=//article[button]");
    const count = await cards.count();
    if (count > 0) {
      const first = cards.first();
      const productName = await first
        .locator("li bdi.font-semibold")
        .first()
        .innerText()
        .catch(() => "");
      if (productName) {
        await search.fill(productName);
        await expect(cards.first()).toBeVisible();
        await search.fill("");
      }

      // Searching the token number also matches.
      const tokenText = await first
        .locator("p.font-serif")
        .first()
        .innerText()
        .catch(() => "");
      const tokenNumber = tokenText.replace(/\D/g, "");
      if (tokenNumber) {
        await search.fill(tokenNumber);
        await expect(cards.first()).toBeVisible();
        await search.fill("");
      }
    }
  });

  test("status filter chips switch lists", async ({ page }) => {
    for (const label of [/pending/i, /served/i, /cancelled/i, /today/i]) {
      await page.getByRole("button", { name: label }).first().click();
      await expect(
        page.getByRole("button", { name: label }).first(),
      ).toHaveAttribute("aria-pressed", "true");
    }
  });

  test("mark as served and cancel flow on a pending order", async ({
    page,
  }) => {
    // Create a fresh pending order first.
    await page.goto("/generate-token");
    const card = page
      .locator("button", { has: page.locator("p.text-lg") })
      .first();
    await card.click();
    await page.getByRole("button", { name: /^rs 100$/i }).click();
    await page.getByRole("button", { name: /add to order/i }).click();
    await page
      .getByRole("button", { name: /generate token/i })
      .click();
    await page
      .getByRole("button", { name: /payment received/i })
      .click();
    await expect(
      page.locator(".thermal-receipt .receipt-page").first(),
    ).toBeAttached({ timeout: 15_000 });
    await page.getByRole("button", { name: /new order/i }).click();

    // Find the newest pending order and serve it. Order cards are the
    // <article> elements that have a direct <button> child (the receipt
    // button); page-level wrappers do not.
    await page.goto("/orders");
    const pendingCard = page
      .locator("xpath=//article[button]")
      .filter({ has: page.getByRole("button", { name: /mark as served/i }) })
      .first();
    // A pending order was just created above, so one must exist.
    await expect(pendingCard).toBeVisible({ timeout: 15_000 });

    await pendingCard
      .getByRole("button", { name: /mark as served/i })
      .click();
    await expect(
      page.getByText(/order marked as served/i).first(),
    ).toBeVisible({ timeout: 10_000 });

    // Cancel a second fresh order to exercise the confirm dialog.
    await page.goto("/generate-token");
    await card.click();
    await page.getByRole("button", { name: /^rs 100$/i }).click();
    await page.getByRole("button", { name: /add to order/i }).click();
    await page
      .getByRole("button", { name: /generate token/i })
      .click();
    await page
      .getByRole("button", { name: /payment received/i })
      .click();
    await expect(
      page.locator(".thermal-receipt .receipt-page").first(),
    ).toBeAttached({ timeout: 15_000 });
    await page.getByRole("button", { name: /new order/i }).click();

    await page.goto("/orders");
    const cancelCard = page
      .locator("xpath=//article[button]")
      .filter({ has: page.getByRole("button", { name: /mark as served/i }) })
      .first();
    await expect(cancelCard).toBeVisible({ timeout: 15_000 });
    await cancelCard.getByRole("button", { name: /^cancel$/i }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: /cancel order/i }).click();
    await expect(
      page.getByText(/order cancelled/i).first(),
    ).toBeVisible({ timeout: 10_000 });
  });

  test("reprint opens the receipt detail", async ({ page }) => {
    await page.goto("/orders");
    const receiptButton = page
      .getByRole("button", { name: /view receipt for token/i })
      .first();
    const found = await receiptButton
      .waitFor({ timeout: 10_000 })
      .then(() => true)
      .catch(() => false);
    test.skip(!found, "No orders to reprint");
    await receiptButton.click();
    await expect(
      page.getByRole("heading", { name: /receipt/i }).first(),
    ).toBeVisible();
    await expect(page.getByText(/subtotal/i)).toBeVisible();
  });
});
