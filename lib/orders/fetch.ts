"use server";

import { createClient } from "@/lib/supabase/server";
import type { Order, OrderItem } from "@/lib/supabase/database.types";

import { sortOrders } from "./sort";

export type OrdersWithItems = {
  orders: Order[];
  itemsByOrderId: Record<string, OrderItem[]>;
  loadError: string | null;
};

export async function getOrdersWithItems(): Promise<OrdersWithItems> {
  const supabase = await createClient();

  const { data: orders, error: ordersError } = await supabase
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);

  if (ordersError || !orders) {
    return {
      orders: [],
      itemsByOrderId: {},
      loadError:
        ordersError?.code === "42P01" || ordersError?.code === "PGRST205"
          ? "The orders table is not set up yet. Run the Supabase migration, then refresh this page."
          : "Could not load orders from Supabase. Check your connection and try again.",
    };
  }

  const sortedOrders = sortOrders(orders ?? []);
  const orderIds = sortedOrders.map((order) => order.id);

  const { data: items, error: itemsError } = await supabase
    .from("order_items")
    .select("*")
    .in("order_id", orderIds)
    .order("position", { ascending: true });

  const itemsByOrderId: Record<string, OrderItem[]> = {};

  if (!itemsError && items) {
    for (const item of items) {
      if (!itemsByOrderId[item.order_id]) {
        itemsByOrderId[item.order_id] = [];
      }
      itemsByOrderId[item.order_id].push(item);
    }
  }

  return { orders: sortedOrders, itemsByOrderId, loadError: null };
}
