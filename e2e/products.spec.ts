import { expect, test } from "@playwright/test";

import { login, uniqueName } from "./helpers";

test.describe("products", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
    await page.goto("/products");
    await expect(
      page.getByRole("button", { name: /add product/i }).first(),
    ).toBeVisible();
  });

  test("add, edit, deactivate, and delete a per-kg product", async ({
    page,
  }) => {
    const name = uniqueName("QA Jalebi Kg");

    // Add
    await page
      .getByRole("button", { name: /add product/i })
      .first()
      .click();
    await page.locator("#product-name").fill(name);
    await page.locator("#product-price").fill("950");
    await page
      .getByRole("dialog")
      .locator("label")
      .filter({ hasText: /per kg/i })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /add product/i })
      .click();
    await expect(page.getByText(name)).toBeVisible({ timeout: 15_000 });

    // Edit
    const card = page.locator("div[data-slot=\"card\"]", { hasText: name }).first();
    await card.getByRole("button", { name: /^edit$/i }).click();
    await page.locator("#product-price").fill("975");
    await page.getByRole("dialog").getByRole("button", { name: /save changes/i }).click();
    await expect(card.getByText(/Rs 975/)).toBeVisible({ timeout: 15_000 });

    // Deactivate
    await card.getByRole("switch").click();
    await expect(card.getByText(/inactive/i)).toBeVisible({ timeout: 15_000 });

    // Delete
    await card.getByRole("button", { name: /^delete$/i }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: /delete product/i })
      .click();
    await expect(page.getByText(name)).toHaveCount(0, { timeout: 15_000 });
  });

  test("add, edit, deactivate, and delete a per-plate product", async ({
    page,
  }) => {
    const name = uniqueName("QA Plate");

    await page
      .getByRole("button", { name: /add product/i })
      .first()
      .click();
    await page.locator("#product-name").fill(name);
    await page.locator("#product-price").fill("120");
    await page
      .getByRole("dialog")
      .locator("label")
      .filter({ hasText: /per plate/i })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /add product/i })
      .click();
    await expect(page.getByText(name)).toBeVisible({ timeout: 15_000 });

    const card = page.locator("div[data-slot=\"card\"]", { hasText: name }).first();
    await card.getByRole("button", { name: /^edit$/i }).click();
    await page.locator("#product-price").fill("130");
    await page.getByRole("dialog").getByRole("button", { name: /save changes/i }).click();
    await expect(card.getByText(/Rs 130/)).toBeVisible({ timeout: 15_000 });

    await card.getByRole("switch").click();
    await expect(card.getByText(/inactive/i)).toBeVisible({ timeout: 15_000 });

    await card.getByRole("button", { name: /^delete$/i }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: /delete product/i })
      .click();
    await expect(page.getByText(name)).toHaveCount(0, { timeout: 15_000 });
  });
});
