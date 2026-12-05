import { expect, test, type Page } from "@playwright/test";

import { login } from "./helpers";

function karachiTodayKey() {
  return new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Karachi",
  });
}

function shortDate(key: string) {
  const [year, month, day] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en-PK", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function money(text: string) {
  return parseInt(text.replace(/[^0-9]/g, ""), 10) || 0;
}

/** Reads a summary card value ("Total Sales", "Total Expenses", ...) in Rs. */
async function metricValue(page: Page, label: string) {
  const card = page
    .locator("div.rounded-xl", { hasText: label })
    .last();
  return money(await card.locator("p.tabular-nums").first().innerText());
}

test.describe("closing", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
    await page.goto("/closing");
    await expect(
      page.getByRole("heading", { name: /closing/i }).first(),
    ).toBeVisible();
  });

  test("close today, check expected cash and difference, re-close updates", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const todayKey = karachiTodayKey();
    const todayLabel = shortDate(todayKey);

    // Wait for day metrics to finish loading: the Expected Cash figure must
    // stop changing and reflect real activity (sales or expenses > 0).
    const opening = 500;
    await page.locator("#opening-cash").fill(String(opening));

    const expectedCard = page
      .locator("div.rounded-xl", { hasText: "Expected Cash" })
      .last()
      .locator("p.tabular-nums")
      .first();
    await expect
      .poll(
        async () => {
          const sales = await metricValue(page, "Total Sales");
          const expenses = await metricValue(page, "Total Expenses");
          const first = await expectedCard.innerText();
          await page.waitForTimeout(500);
          const second = await expectedCard.innerText();
          return (
            first === second &&
            money(first) === opening + sales - expenses &&
            (sales > 0 || expenses > 0)
          );
        },
        { timeout: 30_000, intervals: [500, 1000, 2000] },
      )
      .toBe(true);

    // Counted == expected -> difference shows "Matches".
    const expected = money(await expectedCard.innerText());
    await page.locator("#counted-cash").fill(String(expected));
    await expect(
      page.getByText(/difference\s*·\s*matches/i).first(),
    ).toBeVisible();

    // Close the day (or update it if a previous run already closed today).
    const closeButton = page
      .getByRole("button", { name: /^(close day|update closing)$/i })
      .first();
    await expect(closeButton).toBeVisible({ timeout: 15_000 });
    await closeButton.click();

    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    // When changes are still waiting to sync, closing needs an explicit
    // acknowledgement checkbox first.
    const ackBox = dialog.getByRole("checkbox");
    if (await ackBox.count()) {
      await ackBox.check();
    }
    await dialog
      .getByRole("button", { name: /^(close day|update closing)$/i })
      .click();

    await expect(page.getByText(/day closed/i).first()).toBeVisible({
      timeout: 20_000,
    });

    // Exactly one closing record exists for today.
    await expect(
      page.getByText(todayLabel, { exact: true }),
    ).toHaveCount(1);

    // Re-close with counted cash 100 above the *current* expected -> "Extra".
    // (Expected cash can drift if a sale lands mid-test.)
    const expectedNow = money(await expectedCard.innerText());
    await page.locator("#counted-cash").fill(String(expectedNow + 100));
    await page
      .getByRole("button", { name: /update closing/i })
      .click();
    const updateDialog = page.getByRole("alertdialog");
    await expect(updateDialog).toBeVisible();
    const updateAck = updateDialog.getByRole("checkbox");
    if (await updateAck.count()) {
      await updateAck.check();
    }
    await updateDialog
      .getByRole("button", { name: /update closing/i })
      .click();
    await expect(
      page.getByText(/difference\s*·\s*extra/i).first(),
    ).toBeVisible({ timeout: 20_000 });

    // Still only one closing for today.
    await expect(
      page.getByText(todayLabel, { exact: true }),
    ).toHaveCount(1);
  });
});
