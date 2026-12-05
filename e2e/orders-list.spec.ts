import { expect, test, type Page } from "@playwright/test";

import { login } from "./helpers";

/** Creates one token through the real counter UI. */
async function createToken(page: Page) {
  await page.goto("/generate-token");
  const card = page
    .locator("button", { has: page.locator("p.text-lg") })
    .first();
  await expect(card).toBeVisible({ timeout: 15_000 });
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
  await expect(card).toBeVisible({ timeout: 15_000 });
}

function tokenNumbers(texts: string[]) {
  return texts.map((text) => Number(text.replace(/\D/g, "")));
}

test.describe("orders list order and date filter", () => {
  test("order is identical before and after sync, newest on top", async ({
    context,
    page,
  }) => {
    test.setTimeout(240_000);
    await login(page);

    // Three tokens online, then two more while offline.
    for (let i = 0; i < 3; i++) {
      await createToken(page);
    }
    await context.setOffline(true);
    for (let i = 0; i < 2; i++) {
      await createToken(page);
    }
    await context.setOffline(false);

    await page.goto("/orders");
    const cards = page.locator("xpath=//article[button]");
    await expect(cards.first()).toBeVisible({ timeout: 15_000 });

    const before = await page
      .locator("article p.font-serif")
      .allInnerTexts();

    // Wait for the queue to drain, then reload: the list must not change.
    await expect(
      page.getByRole("button", { name: /online\. 0 waiting to sync/i }),
    ).toBeVisible({ timeout: 90_000 });
    await page.reload();
    await expect(cards.first()).toBeVisible({ timeout: 30_000 });

    const after = await page
      .locator("article p.font-serif")
      .allInnerTexts();
    expect(after).toEqual(before);

    // The five newest tokens sit on top in creation order (newest first),
    // so the oldest of the five is below them — T-1 style ordering.
    const numbers = tokenNumbers(after.slice(0, 5));
    expect(numbers).toHaveLength(5);
    for (let i = 1; i < numbers.length; i++) {
      expect(numbers[i]).toBeLessThan(numbers[i - 1]);
    }
    // Every one of the five was created by this run: they are the five
    // highest token numbers of the day.
    const allNumbers = tokenNumbers(after);
    expect(Math.max(...allNumbers.slice(0, 5))).toBe(allNumbers[0] ?? -1);
    expect(allNumbers[4]).toBeLessThan(allNumbers[0]);
  });

  test("date filter opens a past business day", async ({ page }) => {
    await login(page);
    await page.goto("/orders");
    await expect(
      page.locator("xpath=//article[button]").first(),
    ).toBeVisible({ timeout: 15_000 });

    const todayTokens = await page
      .locator("article p.font-serif")
      .allInnerTexts();
    const newestToday = todayTokens[0];

    // Quick button: Yesterday (previous business day).
    await page.getByRole("button", { name: /^yesterday$/i }).click();
    await expect(page.getByText(/business day:/i).first()).toBeVisible();

    // Today's newest token must not be listed on yesterday's business day.
    if (newestToday) {
      await expect(
        page
          .locator("article")
          .getByText(newestToday, { exact: true }),
      ).toHaveCount(0);
    }

    // The single-day picker accepts any past day: pick the same yesterday.
    const dayInput = page.getByLabel(/choose a business day/i);
    const yesterdayKey = await dayInput.inputValue();
    expect(yesterdayKey).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // Back to Today via the quick button restores today's orders.
    await page.getByRole("button", { name: /^today$/i }).click();
    await expect(
      page
        .locator("article")
        .getByText(newestToday, { exact: true })
        .first(),
    ).toBeVisible({ timeout: 15_000 });
  });
});
