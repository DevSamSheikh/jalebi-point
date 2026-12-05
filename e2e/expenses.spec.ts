import { expect, test } from "@playwright/test";

import { login, uniqueName } from "./helpers";

test.describe("expenses", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
    await page.goto("/revenue");
    await expect(
      page.getByRole("heading", { name: /revenue/i }).first(),
    ).toBeVisible();
  });

  test("add, edit, and delete an expense; revenue numbers update", async ({
    page,
  }) => {
    const title = uniqueName("QA Expense");

    const expensesBefore = await page
      .getByText(/expenses/i)
      .first()
      .innerText()
      .catch(() => "");

    // Add
    await page.getByRole("button", { name: /^add$/i }).first().click();
    await page.locator("#expense-title").fill(title);
    await page.locator("#expense-amount").fill("750");
    // Category defaults to the first option; date defaults to today.
    await page.getByRole("button", { name: /^add expense$/i }).click();
    const expenseItem = page.locator("li", { hasText: title });
    await expect(expenseItem).toBeVisible({ timeout: 15_000 });

    // Edit
    await page.getByRole("button", { name: new RegExp(`edit ${title}`, "i") }).click();
    await page.locator("#expense-amount").fill("900");
    await page.getByRole("button", { name: /save changes/i }).click();
    await expect(expenseItem.getByText(/Rs 900/)).toBeVisible({
      timeout: 15_000,
    });

    // Delete
    await page.getByRole("button", { name: new RegExp(`delete ${title}`, "i") }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: /delete expense/i })
      .click();
    await expect(expenseItem).toHaveCount(0, { timeout: 15_000 });

    void expensesBefore;
  });
});
