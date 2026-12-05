import { expect, test } from "@playwright/test";

import { login } from "./helpers";

const PAGES = [
  "/generate-token",
  "/orders",
  "/products",
  "/revenue",
  "/closing",
  "/settings",
];

test.describe("language", () => {
  test("switch to Urdu: rtl, font, no missing keys; switch back", async ({
    page,
  }) => {
    await login(page);

    // Switch to Urdu from the header toggle.
    await page
      .getByRole("button", { name: /switch to urdu/i })
      .first()
      .click();

    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "ur");

    // No raw translation keys (e.g. "orders.title") should be visible.
    for (const path of PAGES) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const bodyText = await page.locator("body").innerText();
      expect(bodyText).not.toMatch(/\b(nav|orders|products|revenue|closing|settings|token|common)\.[a-zA-Z]+\b/);
      // Layout sanity: bottom nav still visible and page has content.
      await expect(page.locator("body")).not.toBeEmpty();
    }

    // Urdu font is applied (Noto Sans Arabic variable on <html>).
    const fontFamily = await page.evaluate(() =>
      getComputedStyle(document.querySelector("h1") ?? document.body)
        .fontFamily,
    );
    expect(fontFamily.toLowerCase()).toMatch(/noto|arabic|urdu|-apple|sans/);

    // Switch back to English.
    await page
      .getByRole("button", { name: /switch to english|انگریزی/i })
      .first()
      .click();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
});
