"use client";

import { useLiveQuery } from "dexie-react-hooks";

import { getLocalOrders } from "@/lib/orders/local";
import type { Product } from "@/lib/supabase/database.types";

import { db } from "./local-db";

/** All products, active first, in the same order the pages show them. */
export function useLocalProducts(): Product[] | undefined {
  return useLiveQuery(async () => {
    const products = await db.products.toArray();

    return products.sort(
      (a, b) =>
        Number(b.is_active) - Number(a.is_active) ||
        a.created_at.localeCompare(b.created_at),
    );
  }, []);
}

/** Recent cached orders, newest first, with their items. */
export function useLocalOrders(limit = 50) {
  return useLiveQuery(() => getLocalOrders(limit), [limit]);
}

/** The single settings row, or undefined before the first sync. */
export function useLocalSettings() {
  return useLiveQuery(() => db.settings.get(1), []);
}

/** Number of writes still waiting to reach Supabase. */
export function usePendingSyncCount(): number {
  return useLiveQuery(() => db.sync_queue.count(), [], 0) ?? 0;
}

/**
 * Bumps whenever cached rows change, so computed screens can refresh.
 * Order status counts and expense totals are included because edits keep
 * the row count the same.
 */
export function useLocalDataVersion() {
  return useLiveQuery(async () => {
    const [orderRows, itemCount, expenseRows, closingRows, products] =
      await Promise.all([
        db.orders.toArray(),
        db.order_items.count(),
        db.expenses.toArray(),
        db.daily_closings.toArray(),
        db.products.count(),
      ]);

    const statusKey = orderRows
      .map((order) => `${order.id}:${order.status}`)
      .join(",");
    const expenseTotal = expenseRows.reduce(
      (sum, expense) => sum + expense.amount,
      0,
    );
    const latestClosing = closingRows
      .map((closing) => closing.closed_at)
      .sort()
      .at(-1);

    return [
      orderRows.length,
      itemCount,
      expenseRows.length,
      Math.round(expenseTotal * 100),
      closingRows.length,
      latestClosing ?? "",
      products,
      statusKey,
    ].join("|");
  }, []);
}
