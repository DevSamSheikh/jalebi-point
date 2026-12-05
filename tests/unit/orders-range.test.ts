import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/lib/db/local-db";
import { getLocalOrdersInRange } from "@/lib/orders/local";
import { createLocalOrder } from "@/lib/orders/local";
import type {
  CreateOrderItem,
  Settings,
} from "@/lib/supabase/database.types";

const ITEMS: CreateOrderItem[] = [
  { product_name: "Jalebi", price_type: "kg", unit_price: 800, quantity: 0.5 },
];

async function clearDb() {
  await db.transaction("rw", db.tables, async () => {
    for (const table of db.tables) {
      await table.clear();
    }
  });
}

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
  await setDayCutoff("04:00");
  vi.useFakeTimers({ toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("getLocalOrdersInRange with the business-day cutoff", () => {
  it("an order at 01:30 AM belongs to the previous business day", async () => {
    // 2026-12-05 20:30 UTC = 01:30 PKT on Dec 6 -> business date Dec 5.
    vi.setSystemTime(new Date("2026-12-05T20:30:00.000Z"));
    const created = await createLocalOrder(ITEMS);
    expect(created.ok).toBe(true);
    if (created.ok) {
      expect(created.order.order_date).toBe("2026-12-05");
    }

    const businessDay = await getLocalOrdersInRange("2026-12-05", "2026-12-05");
    expect(businessDay.orders).toHaveLength(1);

    // The calendar date Dec 6 has no orders: the cutoff moved it back.
    const calendarDay = await getLocalOrdersInRange("2026-12-06", "2026-12-06");
    expect(calendarDay.orders).toHaveLength(0);

    // A multi-day range still finds it.
    const wide = await getLocalOrdersInRange("2026-12-04", "2026-12-06");
    expect(wide.orders).toHaveLength(1);
  });

  it("returns orders newest-first with T-1 at the bottom", async () => {
    vi.setSystemTime(new Date("2026-12-05T10:00:00.000Z")); // 15:00 PKT Dec 5
    await createLocalOrder(ITEMS); // T-1

    vi.setSystemTime(new Date("2026-12-05T10:05:00.000Z"));
    await createLocalOrder(ITEMS); // T-2

    vi.setSystemTime(new Date("2026-12-05T10:10:00.000Z"));
    const third = await createLocalOrder(ITEMS); // T-3

    const { orders } = await getLocalOrdersInRange("2026-12-05", "2026-12-05");

    expect(orders).toHaveLength(3);
    expect(orders.map((o) => o.token_number)).toEqual([3, 2, 1]);
    expect(orders[2].token_number).toBe(1);
    expect(orders[0].id).toBe(third.ok ? third.order.id : "");
  });

  it("orders created in the same millisecond keep creation order via sort_seq", async () => {
    vi.setSystemTime(new Date("2026-12-05T10:00:00.000Z"));
    await createLocalOrder(ITEMS); // T-1
    await createLocalOrder(ITEMS); // T-2, identical created_at

    const { orders } = await getLocalOrdersInRange("2026-12-05", "2026-12-05");

    expect(orders.map((o) => o.token_number)).toEqual([2, 1]);
  });
});
