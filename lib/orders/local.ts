"use client";

import { db } from "@/lib/db/local-db";
import type { Order, OrderItem } from "@/lib/supabase/database.types";

export type LocalOrders = {
  orders: Order[];
  itemsByOrderId: Record<number, OrderItem[]>;
};

/** The most recent cached orders, newest first, with their items. */
export async function getLocalOrders(limit = 50): Promise<LocalOrders> {
  const orders = await db.orders
    .orderBy("created_at")
    .reverse()
    .limit(limit)
    .toArray();

  const itemsByOrderId: Record<number, OrderItem[]> = {};

  if (orders.length === 0) {
    return { orders, itemsByOrderId };
  }

  const items = await db.order_items
    .where("order_id")
    .anyOf(orders.map((order) => order.id))
    .toArray();

  for (const item of items) {
    (itemsByOrderId[item.order_id] ??= []).push(item);
  }

  for (const list of Object.values(itemsByOrderId)) {
    list.sort((a, b) => a.id - b.id);
  }

  return { orders, itemsByOrderId };
}
