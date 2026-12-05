import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/lib/db/local-db";
import { tokenCounterKey } from "@/lib/db/prefs";
import { karachiDateKey } from "@/lib/db/dates";
import {
  createLocalOrder,
  setLocalOrderStatus,
} from "@/lib/orders/local";
import { setDeviceCode } from "@/lib/db/prefs";
import type {
  CreateOrderItem,
  Settings,
} from "@/lib/supabase/database.types";

const ITEMS: CreateOrderItem[] = [
  { product_name: "Jalebi", price_type: "kg", unit_price: 800, quantity: 0.5 },
];

const ITEMS_PLATE: CreateOrderItem[] = [
  { product_name: "Gulab Jamun", price_type: "plate", unit_price: 150, quantity: 2 },
];

async function clearDb() {
  await db.transaction("rw", db.tables, async () => {
    for (const table of db.tables) {
      await table.clear();
    }
  });
}

/** Pins the business-day cutoff to midnight so the calendar-day tests below
 * keep their original meaning; cutoff-specific tests set their own value. */
async function setDayCutoff(cutoff: string) {
  await db.settings.put({
    id: 1,
    shop_name: "Jalebi Point",
    currency_symbol: "Rs",
    token_prefix: "T-",
    language: "en",
    day_cutoff_time: cutoff,
  } as Settings);
}

beforeEach(async () => {
  await clearDb();
  await setDayCutoff("00:00");
  vi.useFakeTimers({ toFake: ["Date"] });
  // 2026-12-05 10:00 UTC = 15:00 Asia/Karachi on 2026-12-05
  vi.setSystemTime(new Date("2026-12-05T10:00:00.000Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("createLocalOrder token counter", () => {
  it("starts at 1 and increments per order on the same day", async () => {
    const first = await createLocalOrder(ITEMS);
    const second = await createLocalOrder(ITEMS_PLATE);

    expect(first.ok && first.order.token_number).toBe(1);
    expect(second.ok && second.order.token_number).toBe(2);
  });

  it("restarts from 1 on the next Asia/Karachi day", async () => {
    const beforeMidnight = await createLocalOrder(ITEMS);
    expect(beforeMidnight.ok && beforeMidnight.order.token_number).toBe(1);

    // 2026-12-05 18:59:59 UTC = 23:59:59 PKT on Dec 5
    vi.setSystemTime(new Date("2026-12-05T18:59:59.000Z"));
    const late = await createLocalOrder(ITEMS);
    expect(late.ok && late.order.token_number).toBe(2);

    // 2026-12-05 19:00:01 UTC = 00:00:01 PKT on Dec 6
    vi.setSystemTime(new Date("2026-12-05T19:00:01.000Z"));
    const nextDay = await createLocalOrder(ITEMS);
    expect(nextDay.ok && nextDay.order.token_number).toBe(1);
    expect(nextDay.ok && nextDay.order.order_date).toBe("2026-12-06");
  });

  it("never reuses a number when the counter row is cleared", async () => {
    await createLocalOrder(ITEMS);
    await createLocalOrder(ITEMS);

    // Simulate a cleared counter with the orders still on the device.
    await db.kv.delete(tokenCounterKey(karachiDateKey()));

    const result = await createLocalOrder(ITEMS);
    expect(result.ok && result.order.token_number).toBe(3);
  });

  it("two simultaneous creations get different token numbers", async () => {
    const [a, b] = await Promise.all([
      createLocalOrder(ITEMS),
      createLocalOrder(ITEMS_PLATE),
    ]);

    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);
    if (a.ok && b.ok) {
      expect(a.order.token_number).not.toBe(b.order.token_number);
      expect([a.order.token_number, b.order.token_number].sort()).toEqual([1, 2]);
    }
  });

  it("rounds line totals and order totals to whole rupees", async () => {
    const result = await createLocalOrder([
      { product_name: "Jalebi", price_type: "kg", unit_price: 700, quantity: 0.143 },
      { product_name: "Plate", price_type: "plate", unit_price: 150, quantity: 2 },
    ]);

    expect(result.ok).toBe(true);
    if (result.ok) {
      // 700 * 0.143 = 100.1 -> 100 ; 150 * 2 = 300 ; total 400
      expect(result.order.total_amount).toBe(400);
      expect(result.items[0].line_total).toBe(100);
      expect(result.items[1].line_total).toBe(300);
    }
  });

  it("rejects an empty item list", async () => {
    const result = await createLocalOrder([]);
    expect(result.ok).toBe(false);
  });

  it("queues exactly one sync_order payload per order", async () => {
    await createLocalOrder(ITEMS);
    await createLocalOrder(ITEMS_PLATE);

    const queued = await db.sync_queue.toArray();
    expect(queued).toHaveLength(2);
    expect(queued.every((q) => q.entity === "orders" && q.operation === "create")).toBe(true);
  });
});

describe("business-day cutoff", () => {
  it("order_date and the token counter follow the cutoff, not midnight", async () => {
    await setDayCutoff("04:00");

    // 2026-12-05 22:30 UTC = 03:30 PKT on Dec 6 -> still business date Dec 5.
    vi.setSystemTime(new Date("2026-12-05T22:30:00.000Z"));
    const beforeCutoff = await createLocalOrder(ITEMS);
    expect(beforeCutoff.ok && beforeCutoff.order.order_date).toBe("2026-12-05");
    expect(beforeCutoff.ok && beforeCutoff.order.token_number).toBe(1);

    // 2026-12-05 23:00:30 UTC = 04:00:30 PKT on Dec 6 -> business date Dec 6.
    vi.setSystemTime(new Date("2026-12-05T23:00:30.000Z"));
    const afterCutoff = await createLocalOrder(ITEMS);
    expect(afterCutoff.ok && afterCutoff.order.order_date).toBe("2026-12-06");
    expect(afterCutoff.ok && afterCutoff.order.token_number).toBe(1);
  });
});

describe("device codes", () => {
  it("changing the device code mid-day never restarts the count", async () => {
    await setDeviceCode("a");
    const first = await createLocalOrder(ITEMS);
    expect(first.ok && first.order.token_number).toBe(1);
    expect(first.ok && first.order.device_code).toBe("A");

    // The code is just a label for clash detection: the same device keeps
    // counting up on the same business date, whatever code is set.
    await setDeviceCode("B");
    const second = await createLocalOrder(ITEMS_PLATE);
    expect(second.ok && second.order.token_number).toBe(2);
    expect(second.ok && second.order.device_code).toBe("B");
    expect(second.ok && second.order.order_date).toBe(
      first.ok ? first.order.order_date : "",
    );

    // Separate counter rows per (business date, device code) are still
    // written for the server-side clash check.
    const counters = await db.kv
      .where("key")
      .startsWith("token_counter:")
      .toArray();
    expect(counters).toHaveLength(2);
  });

  it("setting and removing the device code continues the same count", async () => {
    await setDeviceCode("A");
    const first = await createLocalOrder(ITEMS);
    expect(first.ok && first.order.token_number).toBe(1);

    await setDeviceCode(null);
    const other = await createLocalOrder(ITEMS_PLATE);
    expect(other.ok && other.order.token_number).toBe(2);
    expect(other.ok && other.order.device_code).toBeNull();

    await setDeviceCode("A");
    const again = await createLocalOrder(ITEMS);
    expect(again.ok && again.order.token_number).toBe(3);
  });
});

describe("setLocalOrderStatus", () => {
  it("marks a pending order served and queues the update", async () => {
    const created = await createLocalOrder(ITEMS);
    if (!created.ok) throw new Error("setup failed");

    const result = await setLocalOrderStatus(created.order.id, "served");
    expect(result.ok).toBe(true);

    const order = await db.orders.get(created.order.id);
    expect(order?.status).toBe("served");
    expect(order?.served_at).not.toBeNull();
    expect(order?.status_changed_at).not.toBeNull();

    const queued = await db.sync_queue
      .where("entity")
      .equals("orders")
      .toArray();
    const update = queued.find((q) => q.operation === "update");
    expect(update).toBeDefined();
    expect((update?.payload as { status?: string }).status).toBe("served");
  });

  it("a served order can never go back to pending or be cancelled again", async () => {
    const created = await createLocalOrder(ITEMS);
    if (!created.ok) throw new Error("setup failed");

    await setLocalOrderStatus(created.order.id, "served");

    const again = await setLocalOrderStatus(created.order.id, "cancelled");
    expect(again.ok).toBe(false);

    const order = await db.orders.get(created.order.id);
    expect(order?.status).toBe("served");
  });

  it("a cancelled order cannot be served", async () => {
    const created = await createLocalOrder(ITEMS);
    if (!created.ok) throw new Error("setup failed");

    await setLocalOrderStatus(created.order.id, "cancelled");
    const result = await setLocalOrderStatus(created.order.id, "served");
    expect(result.ok).toBe(false);

    const order = await db.orders.get(created.order.id);
    expect(order?.status).toBe("cancelled");
  });
});
