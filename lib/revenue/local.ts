"use client";

import { businessDateKey } from "@/lib/db/dates";
import { db } from "@/lib/db/local-db";
import { getDayCutoffTime } from "@/lib/db/prefs";

import {
  computeRevenueData,
  emptyRevenueData,
  getDateRange,
  type RevenueData,
  type RevenueRange,
  type TimePeriod,
} from "./compute";

/** Revenue for a period, computed from Dexie instead of Supabase. */
export async function getRevenueData(
  period: TimePeriod,
  range?: RevenueRange,
): Promise<RevenueData> {
  const dayCutoff = await getDayCutoffTime();
  const { startKey, endKey } = getDateRange(
    period,
    range,
    businessDateKey(new Date(), dayCutoff),
  );

  try {
    const orders = await db.orders
      .where("order_date")
      .between(startKey, endKey, true, true)
      .filter((order) => order.status !== "cancelled")
      .toArray();

    const orderIds = orders.map((order) => order.id);

    const [items, expenses] = await Promise.all([
      orderIds.length
        ? db.order_items.where("order_id").anyOf(orderIds).toArray()
        : Promise.resolve([]),
      db.expenses
        .where("expense_date")
        .between(startKey, endKey, true, true)
        .toArray(),
    ]);

    return computeRevenueData(
      orders,
      items,
      expenses.sort((a, b) => b.expense_date.localeCompare(a.expense_date)),
      startKey,
      endKey,
    );
  } catch {
    return emptyRevenueData(startKey, endKey);
  }
}
