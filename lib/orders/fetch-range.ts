"use client";

import { createClient } from "@/lib/supabase/client";
import type { Order, OrderItem } from "@/lib/supabase/database.types";

import type { LocalOrders } from "./local";
import { sortOrders } from "./sort";

const PAGE_SIZE = 100;
const MAX_PAGES = 20;
const ITEM_CHUNK = 50;

/**
 * Fetches orders for a business-date range straight from Supabase, in
 * pages so a long range never blocks the UI. Used by the Orders page date
 * filter for days older than the ~60 day local cache, when online.
 */
export async function fetchRemoteOrdersInRange(
  fromKey: string,
  toKey: string,
): Promise<LocalOrders> {
  const supabase = createClient();
  const orders: Order[] = [];

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data, error } = await supabase
      .from("orders")
      .select("*")
      .gte("order_date", fromKey)
      .lte("order_date", toKey)
      .order("created_at", { ascending: false })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);

    if (error) {
      throw error;
    }

    if (!data || data.length === 0) {
      break;
    }

    orders.push(...data);

    if (data.length < PAGE_SIZE) {
      break;
    }
  }

  const itemsByOrderId: Record<string, OrderItem[]> = {};
  const orderIds = orders.map((order) => order.id);

  for (let i = 0; i < orderIds.length; i += ITEM_CHUNK) {
    const { data: items, error } = await supabase
      .from("order_items")
      .select("*")
      .in("order_id", orderIds.slice(i, i + ITEM_CHUNK))
      .order("position", { ascending: true });

    if (error) {
      throw error;
    }

    for (const item of items ?? []) {
      (itemsByOrderId[item.order_id] ??= []).push(item);
    }
  }

  for (const list of Object.values(itemsByOrderId)) {
    list.sort(
      (a, b) => a.position - b.position || a.id.localeCompare(b.id),
    );
  }

  return { orders: sortOrders(orders), itemsByOrderId };
}
