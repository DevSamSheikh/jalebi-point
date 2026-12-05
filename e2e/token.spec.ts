import { expect, test, type Page } from "@playwright/test";

import { login, uniqueName } from "./helpers";

/** Opens the quantity sheet for the first active product card. */
async function openFirstProduct(page: Page) {
  const card = page
    .locator("button", { has: page.locator("p.text-lg") })
    .first();
  await card.click();
  await expect(
    page.getByRole("button", { name: /add to order/i }),
  ).toBeVisible();
}

async function addAndGenerate(page: Page) {
  // Mobile: the order bar appears once something is in the cart.
  const bar = page.getByRole("button", { name: /generate token/i });
  await expect(bar).toBeVisible({ timeout: 10_000 });
  await bar.click();
  await page
    .getByRole("button", { name: /payment received/i })
    .click();
  // Success screen shows the big token label.
  await expect(
    page.locator(".thermal-receipt .receipt-page").first(),
  ).toBeAttached({ timeout: 15_000 });
}

async function expectTwoReceipts(page: Page) {
  const pages = page.locator(".thermal-receipt .receipt-page");
  await expect(pages).toHaveCount(2);

  const customer = pages.nth(0);
  const packing = pages.nth(1);

  await expect(customer).toContainText(/customer copy/i);
  await expect(customer).toContainText(/\*\*\* paid \*\*\*/i);
  await expect(customer).toContainText(/Rs/);

  await expect(packing).toContainText(/packing copy/i);
  await expect(packing).not.toContainText(/\*\*\* paid \*\*\*/i);
  await expect(packing).not.toContainText(/total/i);
}

test.describe("generate token", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
    await page.goto("/generate-token");
    await expect(
      page.getByRole("heading", { name: /new token/i }),
    ).toBeVisible();
  });

  test("quick amount on a per-kg product", async ({ page }) => {
    await openFirstProduct(page);
    await page.getByRole("button", { name: /^rs 100$/i }).click();
    await page.getByRole("button", { name: /add to order/i }).click();
    await addAndGenerate(page);
    await expectTwoReceipts(page);
    // Verify order type is shown on receipts
    const customerReceipt = page.locator(".thermal-receipt .receipt-page").first();
    await expect(customerReceipt).toContainText(/take away|dine in/i);
    await page.getByRole("button", { name: /new order/i }).click();
  });

  test("quick weight on a per-kg product", async ({ page }) => {
    await openFirstProduct(page);
    await page.getByRole("button", { name: /250 g/i }).click();
    await page.getByRole("button", { name: /add to order/i }).click();
    await addAndGenerate(page);
    await expectTwoReceipts(page);
    await page.getByRole("button", { name: /new order/i }).click();
  });

  test("custom amount on a per-kg product", async ({ page }) => {
    await openFirstProduct(page);
    // Custom section defaults to rupees mode for kg products? Ensure it:
    const custom = page.locator("input[inputmode='decimal']");
    await custom.fill("300");
    await page.getByRole("button", { name: /add to order/i }).click();
    await addAndGenerate(page);
    await expectTwoReceipts(page);
    await page.getByRole("button", { name: /new order/i }).click();
  });

  test("plates on a per-plate product", async ({ page }) => {
    // Create a per-plate product first so the flow is covered even when the
    // project has no plate products seeded.
    const name = uniqueName("QA Plate Token");
    await page.goto("/products");
    await page
      .getByRole("button", { name: /add product/i })
      .first()
      .click();
    await page.locator("#product-name").fill(name);
    await page.locator("#product-price").fill("150");
    await page
      .getByRole("dialog")
      .locator("label")
      .filter({ hasText: /per plate/i })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /add product/i })
      .click();
    await expect(
      page.locator("div[data-slot='card']", { hasText: name }),
    ).toBeVisible({ timeout: 15_000 });

    await page.goto("/generate-token");
    const plateCard = page
      .locator("button", { hasText: name })
      .first();
    await expect(plateCard).toBeVisible({ timeout: 15_000 });
    await plateCard.click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /^2$/ })
      .click();
    await page.getByRole("button", { name: /add to order/i }).click();
    await addAndGenerate(page);
    await expectTwoReceipts(page);
    await page.getByRole("button", { name: /new order/i }).click();

    // Clean up the product so the shop menu stays tidy.
    await page.goto("/products");
    const card = page
      .locator("div[data-slot='card']", { hasText: name })
      .first();
    await card.getByRole("button", { name: /^delete$/i }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: /delete product/i })
      .click();
    await expect(
      page.locator("div[data-slot='card']", { hasText: name }),
    ).toHaveCount(0, { timeout: 15_000 });
  });

  test("order summary shows the correct total before generating", async ({
    page,
  }) => {
    await openFirstProduct(page);
    await page.getByRole("button", { name: /^rs 500$/i }).click();
    await page.getByRole("button", { name: /add to order/i }).click();

    // The cart bar shows the order total: Rs 500 for a Rs 500 amount.
    const bar = page.getByRole("button", { name: /generate token/i });
    await expect(bar).toContainText(/Rs 500/);

    // Clean up: clear the cart so the next test starts empty.
    await bar.click();
    await page.getByRole("button", { name: /^clear$/i }).click();
  });
});
