import Dexie, { type Table } from "dexie";

import type {
  DailyClosing,
  Expense,
  Order,
  OrderItem,
  Product,
  Settings,
} from "@/lib/supabase/database.types";

/** A write made while offline, waiting to be pushed to Supabase. */
export type SyncQueueItem = {
  id?: number;
  entity: "orders" | "order_items" | "expenses" | "daily_closings";
  operation: "create" | "update" | "delete";
  /** The row to push, kept as JSON so any of the synced tables fits. */
  payload: Record<string, unknown>;
  created_at: string;
  /** Failed push attempts so far, for the backoff delay. */
  attempts?: number;
  /** ISO time before which the item should not be retried. */
  next_attempt_at?: string;
  /** If true, this item has a permanent error and should not be retried. */
  permanent_failure?: boolean;
  /** Error message for permanent failures. */
  error_message?: string;
};

/** Small device-local key/value store (device code, token counters). */
export type LocalKv = {
  key: string;
  value: unknown;
};

/** Failed pushes reaching this many attempts raise the sync warning. */
export const SYNC_FAILED_ATTEMPT_THRESHOLD = 5;

export function isFailedSyncItem(item: SyncQueueItem) {
  return (
    item.permanent_failure === true ||
    (item.attempts ?? 0) >= SYNC_FAILED_ATTEMPT_THRESHOLD
  );
}

const DB_NAME = "jalebi-point";

class JalebiDatabase extends Dexie {
  products!: Table<Product, number>;
  settings!: Table<Settings, number>;
  orders!: Table<Order, string>;
  order_items!: Table<OrderItem, string>;
  expenses!: Table<Expense, string>;
  daily_closings!: Table<DailyClosing, string>;
  sync_queue!: Table<SyncQueueItem, number>;
  kv!: Table<LocalKv, string>;

  constructor() {
    super(DB_NAME);

    this.version(1).stores({
      products: "id, name, is_active, created_at",
      settings: "id",
      orders: "id, order_date, status, created_at",
      order_items: "id, order_id",
      expenses: "id, expense_date",
      daily_closings: "id, &closing_date, closed_at",
      sync_queue: "++id, entity, created_at",
    });

    this.version(2)
      .stores({
        products: "id, name, is_active, created_at",
        settings: "id",
        orders: "id, order_date, status, created_at",
        order_items: "id, order_id, position",
        expenses: "id, expense_date",
        daily_closings: "id, &closing_date, closed_at",
        sync_queue: "++id, entity, created_at",
        kv: "key",
      })
      .upgrade(async (tx) => {
        // Order and order item ids changed from numbers to UUID strings, so the
        // cached rows cannot be reused; the next sync refills them.
        await tx.table("orders").clear();
        await tx.table("order_items").clear();
      });

    this.version(3)
      .stores({
        products: "id, name, is_active, created_at",
        settings: "id",
        orders: "id, order_date, status, created_at",
        order_items: "id, order_id, position",
        expenses: "id, expense_date",
        daily_closings: "id, &closing_date, closed_at",
        sync_queue: "++id, entity, created_at",
        kv: "key",
      })
      .upgrade(async (tx) => {
        // Expense and closing ids changed from numbers to UUID strings; the
        // next sync refills them. Keep the queue: it may hold offline orders.
        await tx.table("expenses").clear();
        await tx.table("daily_closings").clear();
      });
  }
}

/** The local-first copy of the shop data. Only touch this in the browser. */
export const db = new JalebiDatabase();
