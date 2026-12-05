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
};

const DB_NAME = "jalebi-point";

class JalebiDatabase extends Dexie {
  products!: Table<Product, number>;
  settings!: Table<Settings, number>;
  orders!: Table<Order, number>;
  order_items!: Table<OrderItem, number>;
  expenses!: Table<Expense, number>;
  daily_closings!: Table<DailyClosing, number>;
  sync_queue!: Table<SyncQueueItem, number>;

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
  }
}

/** The local-first copy of the shop data. Only touch this in the browser. */
export const db = new JalebiDatabase();
