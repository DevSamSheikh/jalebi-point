import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/lib/db/local-db";
import { tokenCounterKey } from "@/lib/db/prefs";
import { karachiDateKey } from "@/lib/db/dates";
import {
  createLocalOrder,
  setLocalOrderStatus,
} from "@/lib/orders/local";
import type { CreateOrderItem } from "@/lib/supabase/database.types";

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

beforeEach(async () => {
  await clearDb();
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
