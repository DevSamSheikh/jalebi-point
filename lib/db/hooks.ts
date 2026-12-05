"use client";

import { useLiveQuery } from "dexie-react-hooks";

import {
  getLocalOrders,
  getLocalOrdersInRange,
  type LocalOrders,
} from "@/lib/orders/local";
import type { Product } from "@/lib/supabase/database.types";

import {
  DEFAULT_PRINT_PREFS,
  PRINT_PREFS_KEY,
  type PrintPrefs,
} from "./prefs";
import { db, isFailedSyncItem, type SyncQueueItem } from "./local-db";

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

/** Total orders in the local cache, for empty-state decisions. */
export function useLocalOrderCount(): number {
  return useLiveQuery(() => db.orders.count(), [], 0) ?? 0;
}

/** Cached orders inside a YYYY-MM-DD business-date range, newest first. */
export function useLocalOrdersInRange(
  fromKey: string,
  toKey: string,
): LocalOrders | undefined {
  return useLiveQuery(
    () => getLocalOrdersInRange(fromKey, toKey),
    [fromKey, toKey],
  );
}

/** The single settings row, or undefined before the first sync. */
export function useLocalSettings() {
  return useLiveQuery(() => db.settings.get(1), []);
}

/** Receipt printer preferences for this device, with defaults until loaded. */
export function usePrintPrefs(): PrintPrefs {
  return (
    useLiveQuery(async () => {
      const row = await db.kv.get(PRINT_PREFS_KEY);
      const stored =
        row?.value && typeof row.value === "object"
          ? (row.value as Partial<PrintPrefs>)
          : {};

      return { ...DEFAULT_PRINT_PREFS, ...stored };
    }, []) ?? DEFAULT_PRINT_PREFS
  );
}

/** Number of writes still waiting to reach Supabase. */
export function usePendingSyncCount(): number {
  return useLiveQuery(() => db.sync_queue.count(), [], 0) ?? 0;
}

/** The row id a queued write refers to, across payload shapes. */
function queuePayloadId(item: SyncQueueItem): string | undefined {
  const payload = item.payload as {
    id?: unknown;
    order?: { id?: unknown };
  };

  if (typeof payload.id === "string") {
    return payload.id;
  }

  return typeof payload.order?.id === "string" ? payload.order.id : undefined;
}

/** Ids of rows of one entity still waiting in the sync queue. */
export function usePendingSyncIds(
  entity: SyncQueueItem["entity"],
): string[] {
  return (
    useLiveQuery(async () => {
      const queued = await db.sync_queue
        .where("entity")
        .equals(entity)
        .toArray();

      return queued
        .map(queuePayloadId)
        .filter((id): id is string => typeof id === "string")
        .sort();
    }, [entity]) ?? []
  );
}

/** Ids of orders still waiting in the sync queue, sorted for stable renders. */
export function usePendingSyncOrderIds(): string[] {
  return usePendingSyncIds("orders");
}

/** Queue items that failed pushes and need attention. */
export function useFailedSyncItems(): SyncQueueItem[] {
  return (
    useLiveQuery(async () => {
      const queued = await db.sync_queue.toArray();

      return queued.filter(isFailedSyncItem);
    }, []) ?? []
  );
}

/** Queue items that failed five or more pushes and need attention. */
export function useFailedSyncCount(): number {
  return useFailedSyncItems().length;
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
    const expenseKey = expenseRows
      .map(
        (expense) =>
          `${expense.id}:${expense.title}:${expense.amount}:${expense.category}:${expense.expense_date}`,
      )
      .join(",");
    const closingKey = closingRows
      .map(
        (closing) =>
          `${closing.closing_date}:${closing.closed_at}:${closing.counted_cash}:${closing.difference}`,
      )
      .join(",");

    return [
      orderRows.length,
      itemCount,
      expenseRows.length,
      Math.round(expenseTotal * 100),
      expenseKey,
      closingRows.length,
      closingKey,
      products,
      statusKey,
    ].join("|");
  }, []);
}
