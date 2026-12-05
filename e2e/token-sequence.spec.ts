import { expect, test, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { login, TEST_EMAIL, TEST_PASSWORD } from "./helpers";

// ---------------------------------------------------------------------------
// Node-side Supabase client: asserts what actually landed on the server.
// ---------------------------------------------------------------------------

let sb: SupabaseClient;

test.beforeAll(async () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !TEST_EMAIL || !TEST_PASSWORD) {
    throw new Error("Missing .env.test Supabase credentials.");
  }
  sb = createClient(url, key);
  const { error } = await sb.auth.signInWithPassword({
    email: TEST_EMAIL,
    password: TEST_PASSWORD,
  });
  if (error) throw error;
});

type ServerOrder = {
  id: string;
  token_number: number;
  order_date: string;
  device_code: string | null;
  token_conflict: boolean;
  status: string;
  created_at: string;
};

async function serverOrdersFor(
  deviceCode: string | null,
  sinceIso: string,
): Promise<ServerOrder[]> {
  let query = sb
    .from("orders")
    .select(
      "id, token_number, order_date, device_code, token_conflict, status, created_at",
    )
    .gte("created_at", sinceIso);
  query =
    deviceCode === null
      ? query.is("device_code", null)
      : query.eq("device_code", deviceCode);
  const { data, error } = await query.order("created_at", {
    ascending: true,
  });
  if (error) throw error;
  return (data ?? []) as ServerOrder[];
}

async function currentCutoff(): Promise<string> {
  const { data, error } = await sb
    .from("settings")
    .select("day_cutoff_time")
    .eq("id", 1)
    .single();
  if (error) throw error;
  return (data?.day_cutoff_time as string) ?? "04:00";
}

// ---------------------------------------------------------------------------
// Karachi business-date helpers (mirror lib/db/dates.ts).
// ---------------------------------------------------------------------------

const karachiDateFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Karachi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const karachiTimeFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Karachi",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function shiftKey(key: string, days: number) {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

function businessKey(now: Date, cutoff: string) {
  const [hh, mm] = karachiTimeFmt.format(now).split(":").map(Number);
  const [ch, cm] = cutoff.split(":").map(Number);
  const key = karachiDateFmt.format(now);
  return hh * 60 + mm < ch * 60 + cm ? shiftKey(key, -1) : key;
}

// ---------------------------------------------------------------------------
// UI helpers
// ---------------------------------------------------------------------------

/** Creates one token through the real UI and returns its label (e.g. T-Q12). */
async function createToken(page: Page): Promise<string> {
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

function tokenNumber(label: string) {
  const match = label.match(/(\d+)$/);
  if (!match) throw new Error(`Cannot parse token number from "${label}"`);
  return Number(match[1]);
}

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
  ).toBeVisible({ timeout: 30_000 });
}

async function waitSynced(page: Page) {
  await page.goto("/generate-token");
  await expect(
    page.getByRole("button", { name: /online\. 0 waiting to sync/i }),
  ).toBeVisible({ timeout: 60_000 });
}

/** Waits until the first pull has delivered server orders into Dexie. */
async function waitForFirstPull(page: Page) {
  await page.goto("/orders");
  await expect(
    page.locator("xpath=//article[button]").first(),
  ).toBeVisible({ timeout: 60_000 });
}

/** Sets the business-day cutoff through the real Settings form. */
async function setCutoff(page: Page, cutoff: string) {
  await page.goto("/settings");
  const form = page.locator("form", { has: page.locator("#day-cutoff") });
  await form.locator("#day-cutoff").fill(cutoff);
  await form
    .getByRole("button", { name: /save changes/i })
    .click();
  await expect(form.getByText(/saved/i).first()).toBeVisible({
    timeout: 15_000,
  });
}

function karachiHHMM(offsetMinutes: number) {
  const [hh, mm] = karachiTimeFmt.format(new Date()).split(":").map(Number);
  const total = (((hh * 60 + mm + offsetMinutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(
    total % 60,
  ).padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

test.describe("token sequence", () => {
  test("online: 20 tokens are numbered consecutively in creation order", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const startedAt = new Date().toISOString();
    await login(page);
    await setDeviceCode(page, "Q");
    await page.goto("/generate-token");

    const labels: string[] = [];
    for (let i = 0; i < 20; i++) {
      labels.push(await createToken(page));
      await page.getByRole("button", { name: /new order/i }).click();
    }

    const numbers = labels.map(tokenNumber);
    // Created in order, so the numbers must be strictly increasing by 1.
    for (let i = 1; i < numbers.length; i++) {
      expect(numbers[i]).toBe(numbers[i - 1] + 1);
    }

    await waitSynced(page);
    await expect(async () => {
      const orders = await serverOrdersFor("Q", startedAt);
      const serverNumbers = orders.map((o) => o.token_number);
      expect(serverNumbers).toEqual(numbers);
      expect(new Set(serverNumbers).size).toBe(20);
    }).toPass({ timeout: 30_000 });
  });

  test("offline: tokens continue across reloads and sync without gaps", async ({
    page,
    context,
  }) => {
    test.setTimeout(240_000);
    const startedAt = new Date().toISOString();
    await login(page);
    await page.goto("/generate-token");
    await page.evaluate(() => navigator.serviceWorker?.ready);
    await page.reload();
    await page.waitForLoadState("networkidle");

    // One online token so the device has local data, then sync it.
    await setDeviceCode(page, "W");
    await page.goto("/generate-token");
    const first = await createToken(page);
    await page.getByRole("button", { name: /new order/i }).click();
    await waitSynced(page);

    await context.setOffline(true);
    const labels = [first];
    for (let i = 0; i < 4; i++) {
      labels.push(await createToken(page));
      await page.getByRole("button", { name: /new order/i }).click();
    }

    // Reload while offline: the counter must survive in IndexedDB.
    await page.reload();
    await expect(
      page.getByRole("heading", { name: /new token/i }),
    ).toBeVisible({ timeout: 30_000 });
    for (let i = 0; i < 3; i++) {
      labels.push(await createToken(page));
      await page.getByRole("button", { name: /new order/i }).click();
    }

    const numbers = labels.map(tokenNumber);
    for (let i = 1; i < numbers.length; i++) {
      expect(numbers[i]).toBe(numbers[i - 1] + 1);
    }

    await context.setOffline(false);
    await waitSynced(page);

    await expect(async () => {
      const orders = await serverOrdersFor("W", startedAt);
      expect(orders).toHaveLength(8);
      const byTime = [...orders].sort((a, b) =>
        a.created_at.localeCompare(b.created_at),
      );
      // Server order matches creation order: numbers ascend with time.
      for (let i = 1; i < byTime.length; i++) {
        expect(byTime[i].token_number).toBe(byTime[i - 1].token_number + 1);
      }
      expect(orders.every((o) => !o.token_conflict)).toBe(true);
    }).toPass({ timeout: 45_000 });
  });

  test("double tap and two tabs on one device never skip or duplicate", async ({
    page,
    context,
  }) => {
    test.setTimeout(180_000);
    await login(page);
    await setDeviceCode(page, "E");
    await page.goto("/generate-token");

    // Double tap: two fast clicks on the payment button -> one order.
    const card = page
      .locator("button", { has: page.locator("p.text-lg") })
      .first();
    await card.click();
    await page.getByRole("button", { name: /^rs 100$/i }).click();
    await page.getByRole("button", { name: /add to order/i }).click();
    await page.getByRole("button", { name: /generate token/i }).click();
    const pay = page.getByRole("button", { name: /payment received/i });
    // Two clicks dispatched in the same tick: the isSaving guard must drop
    // the second one even before React re-renders the disabled button.
    await pay.evaluate((el) => {
      el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    const receipt = page
      .locator(".thermal-receipt .receipt-page")
      .first();
    await expect(receipt).toBeAttached({ timeout: 15_000 });
    const firstLabel = (
      await receipt.locator("p.text-4xl").innerText()
    ).trim();
    await page.getByRole("button", { name: /new order/i }).click();

    // Second tab on the SAME device (shared IndexedDB) creates at the same
    // time: the Dexie transaction must serialize the counter.
    const page2 = await context.newPage();
    await page2.goto("/generate-token");
    await expect(
      page2.locator("button", { has: page2.locator("p.text-lg") }).first(),
    ).toBeVisible({ timeout: 15_000 });

    const makeToken = async (p: Page) => {
      const c = p
        .locator("button", { has: p.locator("p.text-lg") })
        .first();
      await c.click();
      await p.getByRole("button", { name: /^rs 100$/i }).click();
      await p.getByRole("button", { name: /add to order/i }).click();
      await p.getByRole("button", { name: /generate token/i }).click();
      await p
        .getByRole("button", { name: /payment received/i })
        .click();
      const r = p.locator(".thermal-receipt .receipt-page").first();
      await expect(r).toBeAttached({ timeout: 15_000 });
      return (await r.locator("p.text-4xl").innerText()).trim();
    };

    const [labelA, labelB] = await Promise.all([
      makeToken(page),
      makeToken(page2),
    ]);
    const nums = [tokenNumber(labelA), tokenNumber(labelB)].sort(
      (a, b) => a - b,
    );
    expect(nums[1]).toBe(nums[0] + 1);
    // And the double-tapped order did not burn a number: the pair starts
    // exactly one above the first token.
    expect(nums[0]).toBe(tokenNumber(firstLabel) + 1);

    await page2.close();
  });

  test("cancelled number is kept and a partial server reset never reuses", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const startedAt = new Date().toISOString();
    await login(page);
    await setDeviceCode(page, "R");
    await page.goto("/generate-token");

    const labels: string[] = [];
    for (let i = 0; i < 3; i++) {
      labels.push(await createToken(page));
      await page.getByRole("button", { name: /new order/i }).click();
    }
    await waitSynced(page);

    // Cancel the middle order on the Orders page.
    await page.goto("/orders");
    const middleLabel = labels[1];
    const card = page
      .locator("xpath=//article[button]")
      .filter({
        has: page.locator("p.font-serif", {
          hasText: new RegExp(`^${middleLabel}$`),
        }),
      })
      .first();
    await card.getByRole("button", { name: /cancel/i }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: /cancel order|yes|confirm/i })
      .click();
    await expect(
      page.getByText(/order cancelled/i).first(),
    ).toBeVisible({ timeout: 10_000 });

    // A new token continues at 4 — the cancelled # is not reused.
    await page.goto("/generate-token");
    const next = await createToken(page);
    expect(tokenNumber(next)).toBe(tokenNumber(labels[2]) + 1);
    await waitSynced(page);

    // Simulate a partial server reset: this device's orders disappear from
    // the server while other devices' orders remain. The device must not
    // reuse numbers — its counter only moves forward.
    const { error: delError } = await sb
      .from("orders")
      .delete()
      .eq("device_code", "R")
      .gte("created_at", startedAt);
    if (delError) throw delError;

    await page.reload();
    await page.waitForLoadState("networkidle");
    await waitSynced(page);

    await page.goto("/generate-token");
    const afterReset = await createToken(page);
    // Last issued number was labels[2]+1; the counter continues, never back.
    expect(tokenNumber(afterReset)).toBe(tokenNumber(next) + 1);
    await waitSynced(page);
  });

  test("device code changes mid-day continue the same count", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const startedAt = new Date().toISOString();
    await login(page);
    await page.goto("/generate-token");

    const first = await createToken(page); // no code yet
    await page.getByRole("button", { name: /new order/i }).click();

    await setDeviceCode(page, "U");
    await page.goto("/generate-token");
    const second = await createToken(page);
    await page.getByRole("button", { name: /new order/i }).click();

    // empty -> U must not restart at 1.
    expect(tokenNumber(second)).toBe(tokenNumber(first) + 1);
    expect(second).toMatch(/U\d+$/);

    await setDeviceCode(page, "");
    await page.goto("/generate-token");
    const third = await createToken(page);
    // U -> empty also continues.
    expect(tokenNumber(third)).toBe(tokenNumber(second) + 1);

    await waitSynced(page);
    await expect(async () => {
      const coded = await serverOrdersFor("U", startedAt);
      const uncoded = await serverOrdersFor(null, startedAt);
      // The two uncoded orders from this test are the ones without "U";
      // just assert the coded order landed with the right number.
      const uOrder = coded.find((o) => o.token_number === tokenNumber(second));
      expect(uOrder).toBeDefined();
      expect(uncoded.length).toBeGreaterThanOrEqual(2);
    }).toPass({ timeout: 30_000 });
  });

  test("two devices with different codes each keep a gap-free sequence", async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const startedAt = new Date().toISOString();
    const context1 = await browser.newContext();
    const context2 = await browser.newContext();
    const page1 = await context1.newPage();
    const page2 = await context2.newPage();

    try {
      await login(page1);
      await login(page2);
      await setDeviceCode(page1, "I");
      await setDeviceCode(page2, "O");
      await page1.goto("/generate-token");
      await page2.goto("/generate-token");
      await page1.evaluate(() => navigator.serviceWorker?.ready);
      await page2.evaluate(() => navigator.serviceWorker?.ready);

      await context1.setOffline(true);
      await context2.setOffline(true);

      const labels1: string[] = [];
      const labels2: string[] = [];
      for (let i = 0; i < 3; i++) {
        labels1.push(await createToken(page1));
        await page1.getByRole("button", { name: /new order/i }).click();
        labels2.push(await createToken(page2));
        await page2.getByRole("button", { name: /new order/i }).click();
      }

      await context1.setOffline(false);
      await context2.setOffline(false);
      await waitSynced(page1);
      await waitSynced(page2);

      for (const labels of [labels1, labels2]) {
        const nums = labels.map(tokenNumber);
        for (let i = 1; i < nums.length; i++) {
          expect(nums[i]).toBe(nums[i - 1] + 1);
        }
      }
      // Different codes -> the two devices may legitimately share numbers.
      expect(labels1[0]).toContain("I");
      expect(labels2[0]).toContain("O");
      expect(labels1[0]).not.toBe(labels2[0]);

      await expect(async () => {
        for (const [code, labels] of [
          ["I", labels1],
          ["O", labels2],
        ] as const) {
          const orders = await serverOrdersFor(code, startedAt);
          const nums = orders.map((o) => o.token_number);
          expect(nums).toEqual(labels.map(tokenNumber));
          expect(orders.every((o) => !o.token_conflict)).toBe(true);
        }
      }).toPass({ timeout: 45_000 });
    } finally {
      await context1.close();
      await context2.close();
    }
  });

  test("two devices with the same code flag the later order, lose nothing", async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const startedAt = new Date().toISOString();
    const context1 = await browser.newContext();
    const context2 = await browser.newContext();
    const page1 = await context1.newPage();
    const page2 = await context2.newPage();

    try {
      await login(page1);
      await login(page2);
      await setDeviceCode(page1, "S");
      await setDeviceCode(page2, "S");
      // Both devices must hold the same server state, or their counters
      // would legitimately differ and no clash could happen.
      await waitForFirstPull(page1);
      await waitForFirstPull(page2);
      await page1.goto("/generate-token");
      await page2.goto("/generate-token");
      await page1.evaluate(() => navigator.serviceWorker?.ready);
      await page2.evaluate(() => navigator.serviceWorker?.ready);

      await context1.setOffline(true);
      await context2.setOffline(true);

      const [label1, label2] = await Promise.all([
        createToken(page1),
        createToken(page2),
      ]);
      // Same code + same counter state -> same number: a real clash.
      expect(tokenNumber(label1)).toBe(tokenNumber(label2));

      await context1.setOffline(false);
      await context2.setOffline(false);
      await waitSynced(page1);
      await waitSynced(page2);

      await expect(async () => {
        const orders = await serverOrdersFor("S", startedAt);
        const clashes = orders.filter(
          (o) => o.token_number === tokenNumber(label1),
        );
        // Both orders saved, exactly one flagged.
        expect(clashes).toHaveLength(2);
        expect(clashes.filter((o) => o.token_conflict)).toHaveLength(1);
      }).toPass({ timeout: 45_000 });
    } finally {
      await context1.close();
      await context2.close();
    }
  });

  test("reinstall recovers the counter from the server high-water mark", async ({
    browser,
  }) => {
    test.setTimeout(300_000);
    const context1 = await browser.newContext();
    const page1 = await context1.newPage();

    try {
      await login(page1);
      await setDeviceCode(page1, "P");
      await page1.goto("/generate-token");
      const labels: string[] = [];
      for (let i = 0; i < 3; i++) {
        labels.push(await createToken(page1));
        await page1.getByRole("button", { name: /new order/i }).click();
      }
      await waitSynced(page1);
      const lastNumber = tokenNumber(labels[2]);

      // "Reinstall": a brand-new browser context has empty IndexedDB.
      const context2 = await browser.newContext();
      const page2 = await context2.newPage();
      try {
        await login(page2);
        await setDeviceCode(page2, "P");
        // A fresh load syncs with code P already set; the pull that brings
        // down the server orders is the same transaction that seeds the
        // counter, so once the orders are visible the mark is in place.
        await page2.reload();
        await page2.goto("/orders");
        await expect(
          page2.locator("p.font-serif", { hasText: labels[2] }).first(),
        ).toBeVisible({ timeout: 60_000 });
        await page2.goto("/generate-token");
        const recovered = await createToken(page2);
        expect(tokenNumber(recovered)).toBe(lastNumber + 1);
      } finally {
        await context2.close();
      }
    } finally {
      await context1.close();
    }
  });

  test("cutoff change mid-day moves only new orders to the new business date", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const startedAt = new Date().toISOString();
    await login(page);
    await setDeviceCode(page, "T");

    const originalCutoff = await currentCutoff();
    // +3 minutes: right now is BEFORE the cutoff -> previous business date.
    // -3 minutes: right now is AFTER the cutoff -> current business date.
    const beforeCutoff = karachiHHMM(3);
    const afterCutoff = karachiHHMM(-3);

    try {
      await setCutoff(page, beforeCutoff);
      await page.goto("/generate-token");
      const order1 = await createToken(page);
      await page.getByRole("button", { name: /new order/i }).click();

      await setCutoff(page, afterCutoff);
      await page.goto("/generate-token");
      const order2 = await createToken(page);

      await waitSynced(page);
      await expect(async () => {
        const orders = await serverOrdersFor("T", startedAt);
        expect(orders).toHaveLength(2);
        const [o1, o2] = [...orders].sort((a, b) =>
          a.created_at.localeCompare(b.created_at),
        );
        // Each order keeps the business date that was in force at creation.
        expect(o1.order_date).toBe(businessKey(new Date(), beforeCutoff));
        expect(o2.order_date).toBe(businessKey(new Date(), afterCutoff));
        expect(o1.order_date).not.toBe(o2.order_date);

        // Numbers continue the business date's high-water mark across all
        // device codes: each order must be exactly one above the highest
        // token already used on ITS business date — never a restart at 1,
        // never a repeat.
        const maxOnDate = async (date: string, excludeId: string) => {
          const { data, error } = await sb
            .from("orders")
            .select("id, token_number")
            .eq("order_date", date);
          if (error) throw error;
          return (data ?? [])
            .filter((o) => o.id !== excludeId)
            .reduce((max, o) => Math.max(max, o.token_number), 0);
        };
        expect(o1.token_number).toBe(
          (await maxOnDate(o1.order_date, o1.id)) + 1,
        );
        expect(o2.token_number).toBe(
          (await maxOnDate(o2.order_date, o2.id)) + 1,
        );
        // The on-screen labels match what the server stored.
        expect(tokenNumber(order1)).toBe(o1.token_number);
        expect(tokenNumber(order2)).toBe(o2.token_number);
      }).toPass({ timeout: 45_000 });
    } finally {
      await setCutoff(page, originalCutoff).catch(() => {});
    }
  });

  test("phone timezone does not change the business date", async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    const startedAt = new Date().toISOString();
    const context = await browser.newContext({
      timezoneId: "America/New_York",
    });
    const page = await context.newPage();

    try {
      await login(page);
      await setDeviceCode(page, "Y");
      await page.goto("/generate-token");
      await createToken(page);
      await waitSynced(page);

      const cutoff = await currentCutoff();
      const expected = businessKey(new Date(), cutoff);
      await expect(async () => {
        const orders = await serverOrdersFor("Y", startedAt);
        expect(orders.length).toBeGreaterThanOrEqual(1);
        for (const order of orders) {
          expect(order.order_date).toBe(expected);
        }
      }).toPass({ timeout: 30_000 });
    } finally {
      await context.close();
    }
  });
});
